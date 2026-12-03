import { Html } from '@effect/ui/html'
import { handle, intro } from '#domain/intro'
import { type Folder, links, places, USER } from '#domain/shell'
import portraitAvif from '../assets/portrait.avif'
import portraitWebp from '../assets/portrait.webp'

/** The open page's heading; focus moves here when a page opens, so a screen reader lands on it. */
export const PageHeading = Html.ref('PageHeading', 'h1')

const TITLE_ID = 'page-title'

const markTone = (tone: string | undefined) =>
  tone === undefined ? undefined : tone === 'quiet' || tone === 'emphasis' ? 'tone-strong' : `tone-${tone}`

const Intro = <M>(h: Html.H<M>) =>
  h.p.class('page-lede').children(
    intro.map((segment) => {
      const tone = markTone(segment.tone)
      return tone === undefined ? segment.text : h.span.class(tone).children(segment.text)
    }),
  )

const Empty = <M>(h: Html.H<M>, line: string) =>
  h.p.class('page-empty').children(h.span.class('page-empty-mark').attr('aria-hidden', 'true').children('∅'), line)

const body = <M>(h: Html.H<M>, folder: Folder) => {
  switch (folder) {
    case 'blog':
      return [
        h.p.class('page-lede').children('Notes on infrastructure, systems, Nix, and making things fast.'),
        Empty(h, 'No posts yet. The first one is being written.'),
      ]
    case 'about':
      return [
        h.figure
          .class('page-portrait')
          .children(
            h.picture.children(
              h.source.attrs({ srcset: portraitAvif, type: 'image/avif' }),
              h.img.attrs({ src: portraitWebp, alt: `Portrait of ${handle}`, width: '480', height: '601' }),
            ),
          ),
        Intro(h),
        h.ul
          .class('page-links')
          .attr('aria-label', 'Elsewhere')
          .children(
            links.map((link) =>
              h.li.children(
                h.span.class('page-links-label').children(link.label),
                h.a
                  .attr('href', link.href)
                  .attr('rel', link.label === 'email' ? undefined : 'me')
                  .children(link.shown),
              ),
            ),
          ),
      ]
    case 'misc':
      return [
        h.p.class('page-lede').children('Odds and ends: hardware, Nix, and things that are nice to look at.'),
        Empty(h, 'Nothing on the shelf yet.'),
      ]
  }
}

/**
 * A folder, opened: the screen's glass grown to fill the window. The bar keeps the
 * terminal's voice and the way back; the body is set for reading.
 */
export const Page = <M>(h: Html.H<M>, folder: Folder, back: M) =>
  h.article
    .class('page')
    .attr('data-page', folder)
    .attr('aria-labelledby', TITLE_ID)
    .children(
      h.header.class('page-bar').children(
        h.button
          // The terminal's own way-out button, so the two read as one control.
          .class('term-leave', 'page-back')
          .attr('type', 'button')
          .attr('aria-keyshortcuts', 'Escape')
          .on('click', back)
          .children(
            h.kbd.class('term-leave-key').attr('aria-hidden', 'true').children('esc'),
            h.span.children('back to the terminal'),
          ),
        h.span.class('page-path').attr('aria-hidden', 'true').children(`${USER}: ${places[folder].cwd}`),
      ),
      h.div
        .class('page-body')
        .children(
          h.h1
            .ref(PageHeading)
            .class('page-title')
            .attrs({ id: TITLE_ID, tabindex: '-1' })
            .children(h.span.class('page-title-path').attr('aria-hidden', 'true').children('~/'), folder),
          ...body(h, folder),
        ),
    )
