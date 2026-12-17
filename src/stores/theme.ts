import { persistentAtom } from '@nanostores/persistent'
import { atom, computed } from 'nanostores'

type ResolvedTheme = 'dark' | 'light'
type Theme = ResolvedTheme | 'system'

const $prefersColorSchemeDark = atom(window ? window.matchMedia('(prefers-color-scheme: dark)').matches : false)

export const $theme = persistentAtom<Theme>('theme', 'dark')

export const $resolvedTheme = computed([$theme, $prefersColorSchemeDark], (theme, prefersColorSchemeDark) => {
  return theme === 'system' ? (prefersColorSchemeDark ? 'dark' : 'light') : theme
})

export function init() {
  // Listen for changes to the system theme preference
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    $prefersColorSchemeDark.set(window.matchMedia('(prefers-color-scheme: dark)').matches)
  })

  const applyTheme = (theme: Theme) => {
    const resolvedTheme = theme === 'system'
      ? ($prefersColorSchemeDark.get() ? 'dark' : 'light')
      : theme
    const isDark = resolvedTheme === 'dark'
    if (document.documentElement.classList.contains('dark') === isDark) return

    document.documentElement.classList.toggle('dark', isDark)
  }

  $theme.subscribe((theme) => applyTheme(theme))
}
