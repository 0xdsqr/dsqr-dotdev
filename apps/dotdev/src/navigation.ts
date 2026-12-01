import { Router } from '@effect/ui'
import { AppRoute } from './routes.ts'

/** The routes with `push` and `replace`; only code that navigates imports this. */
export const AppNavigation = Router.navigable(AppRoute)
