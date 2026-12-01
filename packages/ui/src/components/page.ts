import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { IconLink } from './controls'
import { Icon, type IconName } from './icon'
import { Separator } from './text'
import { ThemeToggle } from './theme-toggle'

const socials: ReadonlyArray<{ label: string; href: string; icon: IconName; profile?: boolean }> = [
  { label: 'GitHub', href: 'https://github.com/0xdsqr', icon: 'github', profile: true },
  { label: 'GitLab', href: 'https://gitlab.com/dave_is_stable', icon: 'gitlab', profile: true },
  { label: 'X', href: 'https://x.com/0xdsqr', icon: 'x', profile: true },
  { label: 'LinkedIn', href: 'https://linkedin.com/in/davedennis93', icon: 'linkedin', profile: true },
  { label: 'Email', href: 'mailto:me@dsqr.dev', icon: 'mail' },
]

/** Social links, the theme toggle, an optional action (the newsletter form), and the sign-off. */
export const Footer = <M, C extends View.Children<M> = []>(
  h: Html.H<M>,
  options: { readonly site: string; readonly action?: C; readonly divider?: boolean },
) =>
  h.footer.class('column', 'footer').children(
    h.div.class('footer-inner', options.divider === false && 'footer-plain').children(
      h.div.class('footer-controls').children(
        h.nav
          .class('footer-links')
          .attr('aria-label', 'Social links')
          .children(
            socials.map(({ label, href, icon, profile }) =>
              IconLink(h, href)
                .attr('rel', profile ? 'me' : undefined)
                .children(Icon(h, icon), h.span.class('visually-hidden').children(label)),
            ),
          ),
        Separator(h),
        ThemeToggle(h, {}),
      ),
      options.action !== undefined && h.div.class('footer-action').children(options.action),
      h.p.class('footer-signoff').children(`© ${new Date().getFullYear()} ${options.site}`),
    ),
  )

/** A full-height page: `main` holds the content, the footer follows it. */
export const Page = <M, C extends View.Children<M>, A extends View.Children<M> = []>(
  h: Html.H<M>,
  options: { readonly site: string; readonly centered?: boolean; readonly action?: A; readonly children: C },
) =>
  h.div.class('page').children(
    h.main
      .class('column', 'page-main', options.centered === true && 'page-centered')
      .attr('id', 'main')
      .children(options.children),
    Footer(h, options.action === undefined ? { site: options.site } : { site: options.site, action: options.action }),
  )
