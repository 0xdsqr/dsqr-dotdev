import { Page } from '@dsqr-dotdev/ui/components/page'
import { NotFoundPage } from '@dsqr-dotdev/ui/components/status'
import { Heading, Text } from '@dsqr-dotdev/ui/components/text'
import { siteHead } from '@dsqr-dotdev/ui/head'
import { Component, Router, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import * as AsyncResult from 'effect/reactivity/AsyncResult'
import { GetHealth } from './queries/GetHealth'
import { AppRoute } from './routes'

const site = 'dsqr studio'

/** Hello, studio: shows whether the API answers. */
const StudioHomeNoDeps = Html.component({
  name: 'StudioHome',
  model: Schema.Struct({}),
  message: Schema.Never,
  queries: { health: { query: GetHealth, args: () => ({}) } },
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const health = h.queries.health
    const message = AsyncResult.isSuccess(health)
      ? health.value.message
      : AsyncResult.isFailure(health)
        ? 'Unable to connect to the API.'
        : 'Connecting to the API…'
    return Page(h, {
      site,
      children: [
        h.section
          .class('stack', 'stack-start', 'stack-md')
          .children(Heading(h).children('Hello, studio.'), Text(h, 'muted').attr('role', 'status').children(message)),
      ],
    })
  },
})

// The check runs in the browser only: the server renders "Connecting…" and the client fetches.
const StudioHome = Component.provide(StudioHomeNoDeps, GetHealth.layer, { server: false })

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
  head: () => siteHead({ title: 'Studio | dsqr.dev' }),
  view: (h, { route }) =>
    AppRoute.match(route, {
      Home: () =>
        StudioHome(h, {
          fallback: () =>
            Page(h, {
              site,
              children: [
                h.section
                  .class('stack', 'stack-start', 'stack-md')
                  .children(
                    Heading(h).children('Hello, studio.'),
                    Text(h, 'muted').attr('role', 'status').children('Connecting to the API…'),
                  ),
              ],
            }),
        }),
      NotFound: () => NotFoundPage(h, { props: { site } }),
    }),
})
