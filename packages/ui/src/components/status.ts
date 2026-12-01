import { Head } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { Page } from './page'
import { Heading, Stack, Text, TextLink } from './text'

/** The designed 404: what happened, and the way home. The server answers it with status 404. */
export const NotFoundPage = Html.component({
  name: 'NotFoundPage',
  props: Schema.Struct({ site: Schema.String }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: () => [Head.title('Page not found')],
  view: (h) =>
    Page(h, {
      site: h.props.site,
      centered: true,
      children: [
        Stack(h, { align: 'center', gap: 'sm', labelledBy: 'status-title' }).children(
          Heading(h).attr('id', 'status-title').children('Page not found'),
          Text(h, 'muted').children("That page doesn't exist, or it has moved."),
          TextLink(h, '/').children('Go to the home page'),
        ),
      ],
    }),
})
