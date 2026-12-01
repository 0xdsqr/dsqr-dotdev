import type { Plugin } from 'vite'
import { THEME_COLOR_ID, themeScript } from './theme-script.ts'

/** The browsers the sites support, matching `browserslist` in the root package.json. */
const targets = ['chrome123', 'edge123', 'firefox120', 'safari17.5', 'ios17.5']

/**
 * Shared build settings for every app. It targets the supported browsers, so modern CSS
 * such as `light-dark()` and nesting ships as written. It also adds what each app's
 * `index.html` needs before first paint: the theme color tag, and the inline script that
 * applies the reader's stored theme so pages never flash the other one. The production
 * server stamps that script with the request's CSP nonce.
 */
export const shell = (options: { readonly themeColor?: string } = {}): Plugin => ({
  name: 'dsqr-dotdev-shell',
  config: () => ({ build: { target: targets, cssTarget: targets } }),
  transformIndexHtml: () => [
    // An app that is always one scheme (Dotdev's night room) fixes the color instead.
    options.themeColor === undefined
      ? { tag: 'meta', attrs: { id: THEME_COLOR_ID, name: 'theme-color' }, injectTo: 'head' }
      : { tag: 'meta', attrs: { name: 'theme-color', content: options.themeColor }, injectTo: 'head' },
    { tag: 'script', children: themeScript, injectTo: 'head' },
  ],
})
