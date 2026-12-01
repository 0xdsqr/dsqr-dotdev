// No imports: Vite's config loads this file directly in Node.

export type Theme = 'light' | 'dark'

export const STORAGE_KEY = 'dsqr-theme'
export const THEME_COLOR_ID = 'theme-color'
export const DARK_QUERY = '(prefers-color-scheme: dark)'
export const THEME_COLOR: Record<Theme, string> = { light: '#fdfdfd', dark: '#1a1b1e' }

/**
 * Runs in `<head>` before first paint, so a stored choice never flashes the other theme.
 * Each app's `index.html` inlines it; the server stamps it with the request's CSP nonce.
 */
export const themeScript = `(function () {
  var key = ${JSON.stringify(STORAGE_KEY)};
  var colors = ${JSON.stringify(THEME_COLOR)};
  var metaId = ${JSON.stringify(THEME_COLOR_ID)};
  var query = matchMedia(${JSON.stringify(DARK_QUERY)});
  function apply() {
    var stored = null;
    try { stored = localStorage.getItem(key); } catch (e) {}
    var theme = stored === 'light' || stored === 'dark' ? stored : query.matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    var meta = document.getElementById(metaId);
    if (meta) meta.setAttribute('content', colors[theme]);
  }
  apply();
  query.addEventListener('change', apply);
})()`
