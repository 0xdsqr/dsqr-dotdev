import { pageHead, siteHead } from '@dsqr-dotdev/ui/head'
import { Head, Router, UiSchema } from '@effect/ui'
import { Html, HtmlHead } from '@effect/ui/html'
import { Schema } from 'effect'
import ogImage from './assets/og.png?url&no-inline'
import { AppRoute } from './routes.ts'
import { ServerRoom } from './serverroom/ServerRoom.ts'
import { site } from './site.ts'

export const AppMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } })

const titleOf = (route: AppRoute) =>
  AppRoute.match(route, {
    Home: () => site.name,
    Blog: () => `Blog | ${site.name}`,
    About: () => `About | ${site.name}`,
    Misc: () => `Misc | ${site.name}`,
    NotFound: () => `Page not found | ${site.name}`,
  })

/**
 * The root: holds the route for the head. Every route renders the same server room, so the
 * room and its terminal live on across navigation; the terminal shows each page as a folder.
 */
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
  head: ({ model }) => [
    ...siteHead({ title: site.name, description: site.description, origin: site.origin, image: ogImage }),
    HtmlHead.link({ rel: 'manifest', href: '/manifest.webmanifest' }),
    HtmlHead.meta({ name: 'color-scheme', content: 'dark' }),
    ...(model.route._tag === 'NotFound'
      ? [Head.title(titleOf(model.route))]
      : pageHead({ title: titleOf(model.route), path: AppRoute.printPath(model.route), origin: site.origin })),
  ],
  view: (h, { route }) => ServerRoom(h, { props: { route } }),
})
