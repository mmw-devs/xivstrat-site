/**
 * 阅读设置：页面设置对话框（阅读模式、视图模式、普通攻击、时间轴、时间/伤害格式、图形 API）与页头深浅色切换。
 * 设置保存在浏览器本地存储中，不进入内容包；新站按站点规则应用可落地的效果。
 */
import { DEFAULT_READING_SETTINGS, READING_SETTING_GROUPS } from '../reading-settings-schema.ts'

export { DEFAULT_READING_SETTINGS, READING_SETTING_GROUPS }
export const READING_SETTINGS_STORAGE_KEY = 'xivstrat:reading-settings'

const THEMES: any = new Set(['system', 'light', 'dark'])
const FONT_SCALES: any = new Set(['normal', 'large'])

const GROUP_VALUES: any = {}
for (const group of READING_SETTING_GROUPS) {
  GROUP_VALUES[group.name] = new Set(group.options.map((option: any) => option.id))
}

export function parseReadingSettings(raw: any): any {
  let value: any = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      return { ...DEFAULT_READING_SETTINGS }
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_READING_SETTINGS }
  }
  const result: any = { ...DEFAULT_READING_SETTINGS }
  if (THEMES.has(value.theme)) result.theme = value.theme
  if (FONT_SCALES.has(value.fontScale)) result.fontScale = value.fontScale
  for (const [name, allowed] of Object.entries(GROUP_VALUES)) {
    if ((allowed as any).has(value[name])) result[name] = value[name]
  }
  return result
}

export function applyReadingSettings(document: any, settings: any): void {
  const root = document.documentElement
  if (settings.theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', settings.theme)
  root.setAttribute('data-font-scale', settings.fontScale)
  root.setAttribute('data-read-mode', settings.readMode)
  root.setAttribute('data-view-mode', settings.viewMode)
  root.setAttribute('data-attack-event', settings.attackEvent)
  root.setAttribute('data-timeline-origin', settings.timelineOrigin)
  root.setAttribute('data-time-format', settings.timeFormat)
  root.setAttribute('data-damage-format', settings.damageFormat)
  root.setAttribute('data-pixi-api-preference', settings.pixijsApiPreference)
}

function readStoredSettings(storage: any): any {
  try {
    return parseReadingSettings(storage?.getItem?.(READING_SETTINGS_STORAGE_KEY) ?? null)
  } catch {
    return { ...DEFAULT_READING_SETTINGS }
  }
}

function writeStoredSettings(storage: any, settings: any): void {
  try {
    storage?.setItem?.(READING_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // 存储不可用时（隐私模式等）只在当前页面应用设置。
  }
}

function queryAll(document: any, selector: any): any[] {
  return typeof document.querySelectorAll === 'function' ? [...document.querySelectorAll(selector)] : []
}

function effectiveTheme(document: any, settings: any): any {
  if (settings.theme !== 'system') return settings.theme
  const rootTheme = document.documentElement.getAttribute?.('data-theme')
  if (rootTheme === 'dark' || rootTheme === 'light') return rootTheme
  const matchMedia = document.defaultView?.matchMedia?.bind(document.defaultView)
  return matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light'
}

export function initReadingSettings({ document, storage }: any): any {
  if (!document) return { destroy: () => {} }
  const optionInputs: any[] = queryAll(document, 'input[data-reading-option]')
  const themeToggles: any[] = queryAll(document, '[data-theme-toggle]')
  const settingsButtons: any[] = queryAll(document, '[data-settings-open]')
  const closeButtons: any[] = queryAll(document, '[data-settings-close]')
  const dialog: any = document.getElementById?.('settings-dialog')
  let settings: any = readStoredSettings(storage)

  const syncControls = () => {
    for (const input of optionInputs) {
      const key = input.dataset?.readingOption
      input.checked = String(settings[key]) === input.value
      if (key === 'viewMode') {
        input.disabled = settings.attackEvent === 'only'
      }
    }
    for (const group of queryAll(document, '[data-setting-group="viewMode"]')) {
      const isDisabled = settings.attackEvent === 'only'
      group.classList?.toggle?.('is-disabled', isDisabled)
    }
  }
  const update = (next: any) => {
    settings = parseReadingSettings(next)
    applyReadingSettings(document, settings)
    writeStoredSettings(storage, settings)
    syncControls()
  }

  applyReadingSettings(document, settings)
  syncControls()

  const onOptionChange = (event: any) => {
    const input = event?.target
    if (!input?.checked) return
    const key = input.dataset?.readingOption
    if (!key) return
    update({ ...settings, [key]: input.value })
  }
  for (const input of optionInputs) input.addEventListener?.('change', onOptionChange)

  const toggleTheme = () => {
    update({ ...settings, theme: effectiveTheme(document, settings) === 'dark' ? 'light' : 'dark' })
  }
  for (const button of themeToggles) button.addEventListener?.('click', toggleTheme)

  const openDialog = () => {
    if (typeof dialog?.showModal === 'function') dialog.showModal()
    else dialog?.setAttribute?.('open', '')
  }
  const closeDialog = () => {
    if (typeof dialog?.close === 'function') dialog.close()
    else dialog?.removeAttribute?.('open')
  }
  const onDialogClick = (event: any) => {
    if (event?.target === dialog) closeDialog()
  }
  for (const button of settingsButtons) button.addEventListener?.('click', openDialog)
  for (const button of closeButtons) button.addEventListener?.('click', closeDialog)
  dialog?.addEventListener?.('click', onDialogClick)

  return {
    getSettings: () => ({ ...settings }),
    destroy: () => {
      for (const input of optionInputs) input.removeEventListener?.('change', onOptionChange)
      for (const button of themeToggles) button.removeEventListener?.('click', toggleTheme)
      for (const button of settingsButtons) button.removeEventListener?.('click', openDialog)
      for (const button of closeButtons) button.removeEventListener?.('click', closeDialog)
      dialog?.removeEventListener?.('click', onDialogClick)
    },
  }
}

export const readingSettingsModule: any = {
  id: 'reading-settings',
  scope: 'site',
  triggers: ['control'],
  create: ({ document, storage }: any) => initReadingSettings({ document, storage }),
}
