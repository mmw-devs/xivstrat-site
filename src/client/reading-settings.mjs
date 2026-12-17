/**
 * 阅读设置：主题（跟随系统/浅色/深色）与正文字号（标准/大）。
 * 设置保存在浏览器本地存储中，不进入内容包。
 */

export const READING_SETTINGS_STORAGE_KEY = 'xivstrat:reading-settings'
export const DEFAULT_READING_SETTINGS = Object.freeze({ theme: 'system', fontScale: 'normal' })
const THEMES = new Set(['system', 'light', 'dark'])
const FONT_SCALES = new Set(['normal', 'large'])

export function parseReadingSettings(raw) {
  let value = raw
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

export function applyReadingSettings(document, settings) {
  const root = document.documentElement
  if (settings.theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', settings.theme)
  root.setAttribute('data-font-scale', settings.fontScale)
}

function readStoredSettings(storage) {
  try {
    return parseReadingSettings(storage?.getItem?.(READING_SETTINGS_STORAGE_KEY) ?? null)
  } catch {
    return { ...DEFAULT_READING_SETTINGS }
  }
}

function writeStoredSettings(storage, settings) {
  try {
    storage?.setItem?.(READING_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // 存储不可用时（隐私模式等）只在当前页面应用设置。
  }
}

export function initReadingSettings({ document, storage } = {}) {
  if (!document) return { destroy: () => {} }
  const themeSelect = document.querySelector('[data-reading-theme]')
  const fontSelect = document.querySelector('[data-reading-font-scale]')
  let settings = readStoredSettings(storage)

  const syncControls = () => {
    if (themeSelect) themeSelect.value = settings.theme
    if (fontSelect) fontSelect.value = settings.fontScale
  }
  const update = (next) => {
    settings = parseReadingSettings(next)
    applyReadingSettings(document, settings)
    writeStoredSettings(storage, settings)
    syncControls()
  }

  applyReadingSettings(document, settings)
  syncControls()

  const onThemeChange = () => update({ ...settings, theme: themeSelect?.value })
  const onFontChange = () => update({ ...settings, fontScale: fontSelect?.value })
  themeSelect?.addEventListener('change', onThemeChange)
  fontSelect?.addEventListener('change', onFontChange)

  return {
    getSettings: () => ({ ...settings }),
    destroy: () => {
      themeSelect?.removeEventListener('change', onThemeChange)
      fontSelect?.removeEventListener('change', onFontChange)
    },
  }
}

export const readingSettingsModule = {
  id: 'reading-settings',
  scope: 'site',
  triggers: ['control'],
  create: ({ document, storage }) => initReadingSettings({ document, storage }),
}
