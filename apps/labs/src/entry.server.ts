/// <reference types="@effect/ui/html/HtmlServerViteDocument" />
import { AppApp } from '@dsqr-dotdev/api/server'
import { layerHttp } from '@effect/ui/html/HtmlServerHttp'
import { Layer } from 'effect'
import { document } from 'virtual:@effect/ui/document'
import { App } from './App'
import { AppRoute } from './routes'

/** One router serves the pages and the API. */
export default Layer.mergeAll(AppApp, layerHttp(App, { routes: AppRoute, document }))

/** Nothing is prerendered: every page is rendered per request, so it can carry a CSP nonce. */
export const prerender: ReadonlyArray<string> = []
