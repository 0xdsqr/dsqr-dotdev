import { Command, Component } from '@effect/ui'
import { Effect } from 'effect'

import { DARK_QUERY, STORAGE_KEY, THEME_COLOR, THEME_COLOR_ID, type Theme } from './theme-script'

const setTheme = (theme: Theme) => {
  document.documentElement.dataset.theme = theme
  document.getElementById(THEME_COLOR_ID)?.setAttribute('content', THEME_COLOR[theme])
}

/** Flips the theme and remembers it, unless the choice matches the system's (then it follows the system again). */
export const ToggleTheme = Command.make('ui/ToggleTheme', { args: {} }, () =>
  Effect.sync(() => {
    const next: Theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    const system: Theme = matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
    try {
      if (next === system) localStorage.removeItem(STORAGE_KEY)
      else localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Storage can be blocked; the choice then lasts for this page only.
    }
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!reduceMotion && 'startViewTransition' in document) document.startViewTransition(() => setTheme(next))
    else setTheme(next)
    return Component.noop
  }),
)
