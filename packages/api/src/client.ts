import { Context, Effect, Layer } from 'effect'
import { FetchHttpClient } from 'effect/http'
import { HttpApiClient } from 'effect/http-api'
import { AppApi, DotdevApi } from './api/api'

const baseUrl = () => (globalThis as { location?: { origin: string } }).location?.origin

/** A typed client for the dsqr.dev API, calling the page's own origin. Browser-side only. */
export class DotdevClient extends Context.Service<DotdevClient, HttpApiClient.ForApi<typeof DotdevApi>>()(
  '@dsqr-dotdev/api/DotdevClient',
) {
  static readonly layer = Layer.effect(
    DotdevClient,
    Effect.suspend(() => HttpApiClient.make(DotdevApi, { baseUrl: baseUrl() })),
  ).pipe(Layer.provide(FetchHttpClient.layer))
}

/** The same for Labs and Studio. */
export class AppClient extends Context.Service<AppClient, HttpApiClient.ForApi<typeof AppApi>>()(
  '@dsqr-dotdev/api/AppClient',
) {
  static readonly layer = Layer.effect(
    AppClient,
    Effect.suspend(() => HttpApiClient.make(AppApi, { baseUrl: baseUrl() })),
  ).pipe(Layer.provide(FetchHttpClient.layer))
}
