import { Page } from '@dsqr-dotdev/ui/components/page'
import { NotFoundPage } from '@dsqr-dotdev/ui/components/status'
import { Mark, Prose, Stack, TextLink } from '@dsqr-dotdev/ui/components/text'
import { siteHead } from '@dsqr-dotdev/ui/head'
import { Router, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { LabsMark } from './components/LabsMark'
import { AppRoute } from './routes'

const site = 'DSQR Labs LLC'

export const AppMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } })

export const App = Html.component({
  name: 'App',
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Struct({ route: AppRoute }),
  message: AppMessage,
}).make({
  init: ($) => ({ route: $.props.route }),
  update: { ChangedRoute: (_, { route }) => ({ route }) },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route })),
  ],
  head: () =>
    siteHead({
      title: site,
      description: 'A one-person consulting studio for systems, infrastructure, performance, and backend engineering.',
    }),
  view: (h, { route }) =>
    AppRoute.match(route, {
      Home: () =>
        Page(h, {
          site,
          centered: true,
          children: [
            Stack(h, { align: 'center', gap: 'sm', labelledBy: 'labs-title' }).children(
              h.h1.attr('id', 'labs-title').children(LabsMark(h), h.span.class('visually-hidden').children(site)),
              Prose(h).children(
                'A one-person consulting studio focused on ',
                Mark(h).children('systems, infrastructure, performance, and backend engineering'),
                '. The goal is simple: help people ship software that stays ',
                Mark(h).children('understandable, operable, and boring in the best way'),
                '. Want to work together? ',
                TextLink(h, 'mailto:me@dsqr.dev').children('me@dsqr.dev'),
              ),
            ),
          ],
        }),
      NotFound: () => NotFoundPage(h, { props: { site } }),
    }),
})
