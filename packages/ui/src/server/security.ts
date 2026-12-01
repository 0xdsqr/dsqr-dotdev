/** Response headers every app sends: static assets, API responses and pages alike. */
export const staticSecurityHeaders: Readonly<Record<string, string>> = {
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'cross-origin-opener-policy': 'same-origin',
  'x-frame-options': 'DENY',
}

/** Pages also get this: scripts must carry the request's nonce; everything else is same-origin. */
export const contentSecurityPolicy = (nonce: string) =>
  [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    // Views set positions and sizes through inline style attributes.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')

export const createNonce = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64')

/** Gives every `<script>` in a rendered page the nonce. The markup is the server's own render. */
export const stampNonce = (html: string, nonce: string) =>
  html.replaceAll(/<script(?=[\s>])/g, `<script nonce="${nonce}"`)
