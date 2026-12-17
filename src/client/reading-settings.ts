/**
 * 阅读设置：主题（跟随系统/浅色/深色）与正文字号（标准/大）。
 * 设置保存在浏览器本地存储中，不进入内容包；同时负责页头深浅色切换按钮与页面设置对话框。
 */
export const READING_SETTINGS_STORAGE_KEY = 'xivstrat:reading-settings'
export const DEFAULT_READING_SETTINGS: any = Object.freeze({ theme: 'system', fontScale: 'normal' })
const THEMES: any = new Set(['system', 'light', 'dark'])
const FONT_SCALES: any = new Set(['normal', 'large'])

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
  return {
    theme: THEMES.has(value.theme) ? value.theme : DEFAULT_READING_SETTINGS.theme,
    fontScale: FONT_SCALES.has(value.fontScale) ? value.fontScale : DEFAULT_READING_SETTINGS.fontScale,
  }
}

export function applyReadingSettings(document: any, settings: any): void {
  const root = document.documentElement
  if (settings.theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', settings.theme)
  root.setAttribute('data-font-scale', settings.fontScale)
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
  const themeSelect: any = document.querySelector?.('[data-reading-theme]')
  const fontSelect: any = document.querySelector?.('[data-reading-font-scale]')
  const themeToggles: any[] = queryAll(document, '[data-theme-toggle]')
  const settingsButtons: any[] = queryAll(document, '[data-settings-open]')
  const dialog: any = document.getElementById?.('settings-dialog')
  let settings: any = readStoredSettings(storage)

  const syncControls = () => {
    if (themeSelect) themeSelect.value = settings.theme
    if (fontSelect) fontSelect.value = settings.fontScale
  }
  const update = (next: any) => {
    settings = parseReadingSettings(next)
    applyReadingSettings(document, settings)
    writeStoredSettings(storage, settings)
    syncControls()
  }

  applyReadingSettings(document, settings)
  syncControls()

  const onThemeChange = () => update({ ...settings, theme: themeSelect?.value })
  const onFontChange = () => update({ ...settings, fontScale: fontSelect?.value })
  themeSelect?.addEventListener?.('change', onThemeChange)
  fontSelect?.addEventListener?.('change', onFontChange)

  const toggleTheme = () => {
    update({ ...settings, theme: effectiveTheme(document, settings) === 'dark' ? 'light' : 'dark' })
  }
  for (const button of themeToggles) button.addEventListener?.('click', toggleTheme)

  const openDialog = () => {
    if (typeof dialog?.showModal === 'function') dialog.showModal()
    else dialog?.setAttribute?.('open', '')
  }
  for (const button of settingsButtons) button.addEventListener?.('click', openDialog)

  return {
    getSettings: () => ({ ...settings }),
    destroy: () => {
      themeSelect?.removeEventListener?.('change', onThemeChange)
      fontSelect?.removeEventListener?.('change', onFontChange)
      for (const button of themeToggles) button.removeEventListener?.('click', toggleTheme)
      for (const button of settingsButtons) button.removeEventListener?.('click', openDialog)
    },
  }
}

export const readingSettingsModule: any = {
  id: 'reading-settings',
  scope: 'site',
  triggers: ['control'],
  create: ({ document, storage }: any) => initReadingSettings({ document, storage }),
}
