import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { ToggleTheme } from '../theme'
import { IconControl } from './controls'
import { Icon } from './icon'

const ThemeToggleMessage = UiSchema.TaggedEnum({ ClickedToggle: {} })

/** Sun and moon swap places; the reader's choice outlives the page. */
export const ThemeToggle = Html.component({
  name: 'ThemeToggle',
  model: Schema.Struct({}),
  message: ThemeToggleMessage,
}).make({
  init: () => ({}),
  update: { ClickedToggle: ($) => $.run(ToggleTheme.make()) },
  view: (h) =>
    IconControl(h)
      .class('theme-toggle')
      .on('click', ThemeToggleMessage.ClickedToggle())
      .children(
        h.span
          .class('theme-glyphs')
          .attr('aria-hidden', 'true')
          .children(
            h.span.class('theme-glyph', 'theme-sun').children(Icon(h, 'sun')),
            h.span.class('theme-glyph', 'theme-moon').children(Icon(h, 'moon')),
          ),
        h.span.class('visually-hidden').children('Switch between light and dark theme'),
      ),
})
