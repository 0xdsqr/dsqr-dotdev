/**
 * The production server for an app that Vite and `@effect/ui/html/HtmlServerVite` built:
 *
 *   <root>/client/           static files; `assets/` holds fingerprinted ones
 *   <root>/server/index.js   `handler` (a web `Request` handler) and `dispose`
 *
 * Run with `node serve.ts <root>`: Node strips the types, and this file imports only Node
 * built-ins, so it needs no build. Static files are indexed once at startup, so only files
 * that exist in the build can ever be served. Everything else (pages, the API, probes) goes
 * to the Effect handler. SIGTERM and SIGINT stop accepting requests, let in-flight ones
 * finish, and dispose the handler's runtime, which closes the database pool.
 */
import { createReadStream } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, relative, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as NodeWebStream } from 'node:stream/web'
import { pathToFileURL } from 'node:url'
import { contentSecurityPolicy, createNonce, stampNonce, staticSecurityHeaders } from './security.ts'

interface ServerModule {
  readonly handler: (request: Request) => Promise<Response>
  readonly dispose: () => Promise<void>
}

interface StaticFile {
  readonly path: string
  readonly size: number
  readonly type: string
  readonly cacheControl: string
}

const types: Readonly<Record<string, string>> = {
  '.avif': 'image/avif',
  '.css': 'text/css; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
}

const root = resolve(process.argv[2] ?? '.')
const clientDir = join(root, 'client')
const { handler, dispose } = (await import(pathToFileURL(join(root, 'server', 'index.js')).href)) as ServerModule

const indexStatic = async (dir: string) => {
  const files = new Map<string, StaticFile>()
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    const url = '/' + relative(dir, path).split(sep).join('/')
    // The page template; pages are rendered per request.
    if (url === '/index.html') continue
    files.set(url, {
      path,
      size: (await stat(path)).size,
      type: types[extname(path)] ?? 'application/octet-stream',
      cacheControl: url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
    })
  }
  return files
}

const files = await indexStatic(clientDir)

const toRequest = (request: IncomingMessage, signal: AbortSignal) => {
  const headers = new Headers()
  for (const [name, value] of Object.entries(request.headers)) {
    if (value === undefined) continue
    for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item)
  }
  const method = request.method ?? 'GET'
  const hasBody = method !== 'GET' && method !== 'HEAD'
  const init: RequestInit & { duplex?: 'half' } = { method, headers, signal }
  if (hasBody) {
    init.body = Readable.toWeb(request) as ReadableStream
    init.duplex = 'half'
  }
  return new Request(new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`), init)
}

const sendStatic = async (request: IncomingMessage, response: ServerResponse, file: StaticFile) => {
  response.writeHead(200, {
    ...staticSecurityHeaders,
    'content-type': file.type,
    'content-length': file.size,
    'cache-control': file.cacheControl,
  })
  if (request.method === 'HEAD') return void response.end()
  await pipeline(createReadStream(file.path), response)
}

const sendDynamic = async (request: IncomingMessage, response: ServerResponse) => {
  const abort = new AbortController()
  const leave = () => {
    if (!response.writableFinished) abort.abort()
  }
  response.once('close', leave)
  try {
    const answer = await handler(toRequest(request, abort.signal))
    const headers = new Headers(answer.headers)
    for (const [name, value] of Object.entries(staticSecurityHeaders)) if (!headers.has(name)) headers.set(name, value)
    if (headers.get('content-type')?.startsWith('text/html')) {
      const nonce = createNonce()
      const html = stampNonce(await answer.text(), nonce)
      headers.set('content-security-policy', contentSecurityPolicy(nonce))
      headers.delete('content-length')
      response.writeHead(answer.status, Object.fromEntries(headers))
      return void response.end(request.method === 'HEAD' ? undefined : html)
    }
    response.writeHead(answer.status, Object.fromEntries(headers))
    if (answer.body === null || request.method === 'HEAD') return void response.end()
    await pipeline(Readable.fromWeb(answer.body as NodeWebStream), response)
  } finally {
    response.off('close', leave)
  }
}

const server = createServer((request, response) => {
  const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
  const file = request.method === 'GET' || request.method === 'HEAD' ? files.get(pathname) : undefined
  const serve = file === undefined ? sendDynamic(request, response) : sendStatic(request, response, file)
  serve.catch((error: unknown) => {
    if (abortedByClient(error)) return
    console.error('Request failed', request.method, pathname, error)
    if (!response.headersSent) response.writeHead(500, { ...staticSecurityHeaders, 'content-type': 'text/plain' })
    response.end(response.headersSent ? undefined : 'Internal server error')
  })
})

const abortedByClient = (error: unknown) =>
  error instanceof Error &&
  (error.name === 'AbortError' || ('code' in error && error.code === 'ERR_STREAM_PREMATURE_CLOSE'))

const host = process.env.HOST ?? '0.0.0.0'
const port = Number(process.env.PORT ?? 3000)
server.listen(port, host, () => console.log(`Listening on http://${host}:${port}`))

let stopping = false
const stop = (signal: string) => {
  if (stopping) return
  stopping = true
  console.log(`${signal}: shutting down`)
  server.close(() => {
    dispose().then(
      () => process.exit(0),
      (error: unknown) => {
        console.error('Dispose failed', error)
        process.exit(1)
      },
    )
  })
  server.closeIdleConnections()
  // In-flight requests get a grace period, then the process stops regardless.
  setTimeout(() => process.exit(1), 10_000).unref()
}
process.on('SIGTERM', () => stop('SIGTERM'))
process.on('SIGINT', () => stop('SIGINT'))
