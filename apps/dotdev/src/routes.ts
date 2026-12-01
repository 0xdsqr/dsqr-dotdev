import { Route } from '@effect/ui'

export const AppRoute = Route.union({
  Home: Route.make('/'),
  About: Route.make('/about'),
  Blog: Route.make('/blog'),
  Misc: Route.make('/misc'),
  NotFound: Route.make('/*'),
})
export type AppRoute = typeof AppRoute.Type
