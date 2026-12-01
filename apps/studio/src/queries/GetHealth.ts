import { AppClient } from '@dsqr-dotdev/api/client'
import { HealthResponse } from '@dsqr-dotdev/api'
import { Query } from '@effect/ui'
import { Effect, Layer, Schema } from 'effect'

/** The API's own health message, fetched from the browser. */
export class GetHealth extends Query.Service<GetHealth>()('studio/GetHealth', {
  success: HealthResponse,
  error: Schema.String,
  staleTime: '30 seconds',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* AppClient
      return () => client.health().pipe(Effect.mapError(() => 'Unable to connect to the API.'))
    }),
  ).pipe(Layer.provide(AppClient.layer))
}
