import type { Html } from '@effect/ui/html'

/** Page and section headings; the level picks the tag and the size. */
export const Heading = <M>(h: Html.H<M>, level: 1 | 2 | 3 = 1) =>
  (level === 1 ? h.h1 : level === 2 ? h.h2 : h.h3).class('heading', `heading-${level}`)

/** A paragraph at reading measure. `muted` is for supporting copy. */
export const Text = <M>(h: Html.H<M>, tone: 'default' | 'muted' = 'default') =>
  h.p.class('text', tone === 'muted' && 'text-muted')

/** The mono intro voice: muted, airy, with highlighted words marked inside. */
export const Prose = <M>(h: Html.H<M>) => h.p.class('prose')

export type MarkTone = 'accent' | 'teal' | 'orange' | 'emerald' | 'indigo' | 'emphasis' | 'quiet'

/** A highlighted word or phrase, underlined with a dotted rule in its tone. */
export const Mark = <M>(h: Html.H<M>, tone: MarkTone = 'emphasis') => h.span.class('mark', `mark-${tone}`)

/** An inline link in running text. Same-site hrefs are routed by the app's router. */
export const TextLink = <M>(h: Html.H<M>, href: string) => h.a.class('text-link').attr('href', href)

/** A vertical group. `labelledBy` makes it a landmark section named by its heading. */
export const Stack = <M>(
  h: Html.H<M>,
  options: {
    readonly align?: 'start' | 'center'
    readonly gap?: 'sm' | 'md' | 'lg'
    readonly labelledBy?: string
  } = {},
) => {
  const classes = ['stack', `stack-${options.align ?? 'start'}`, `stack-${options.gap ?? 'md'}`] as const
  return options.labelledBy === undefined
    ? h.div.class(...classes)
    : h.section.class(...classes).attr('aria-labelledby', options.labelledBy)
}

/** A small dot between inline items. */
export const Separator = <M>(h: Html.H<M>) => h.span.class('separator').attr('aria-hidden', 'true')
