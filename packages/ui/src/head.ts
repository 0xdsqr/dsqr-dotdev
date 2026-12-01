import { Head } from '@effect/ui'
import { HtmlHead } from '@effect/ui/html'
import appleTouchIcon from './assets/apple-touch-icon.png?url&no-inline'
import mark from './assets/mark.svg?url&no-inline'

/**
 * Head entries every app's root component returns: language, title, description and their
 * Open Graph twins, a share image, and icons. Static tags (charset, viewport, stylesheet,
 * theme color) live in each app's `index.html`.
 */
export const siteHead = (options: {
  readonly title: string
  readonly description?: string
  /** Public origin such as `https://dsqr.dev`; enables absolute share URLs. */
  readonly origin?: string
  /** A fingerprinted image URL (imported with `?url`) for link previews. */
  readonly image?: string
}) => [
  HtmlHead.lang('en'),
  Head.title(options.title),
  HtmlHead.meta({ property: 'og:type', content: 'website' }),
  HtmlHead.meta({ property: 'og:site_name', content: options.title }),
  HtmlHead.meta({ property: 'og:title', content: options.title }),
  HtmlHead.meta({ name: 'twitter:card', content: options.image === undefined ? 'summary' : 'summary_large_image' }),
  ...(options.description === undefined
    ? []
    : [
        HtmlHead.meta({ name: 'description', content: options.description }),
        HtmlHead.meta({ property: 'og:description', content: options.description }),
      ]),
  ...(options.origin === undefined || options.image === undefined
    ? []
    : [HtmlHead.meta({ property: 'og:image', content: new URL(options.image, options.origin).href })]),
  HtmlHead.link({ rel: 'icon', type: 'image/svg+xml', href: mark }),
  HtmlHead.link({ rel: 'apple-touch-icon', href: appleTouchIcon }),
]

/** A page's title and canonical URL (canonical only when the public origin is known). */
export const pageHead = (options: { readonly title: string; readonly path: string; readonly origin?: string }) => [
  Head.title(options.title),
  HtmlHead.meta({ property: 'og:title', content: options.title }),
  ...(options.origin === undefined
    ? []
    : [HtmlHead.link({ rel: 'canonical', href: new URL(options.path, options.origin).href })]),
]
