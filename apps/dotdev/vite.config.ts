import { shell } from '@dsqr-dotdev/ui/vite'
import { plugin as htmlServer } from '@effect/ui/html/HtmlServerVite'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  plugins: [
    shell({ themeColor: '#07050d' }),
    htmlServer({ entry: '/src/entry.server.ts', serverOutDir: 'dist/server' }),
  ],
  build: { outDir: 'dist/client' },
  // A build bundles the server's dependencies, so the runtime needs no node_modules.
  // Dev keeps them external, so Node loads CommonJS packages such as pg natively.
  ...(command === 'build' ? { ssr: { noExternal: true } } : {}),
}))
