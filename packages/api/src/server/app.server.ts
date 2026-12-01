import { Database } from '@dsqr-dotdev/database/server'
import { Effect, Layer } from 'effect'
import { HttpServer } from 'effect/http'
import { HttpApiBuilder } from 'effect/http-api'
import { AppApi, DotdevApi } from '../api/api'
import { HealthCheck } from './health-check.server'
import { AppHealthHandlers, DotdevHealthHandlers } from './http/health.server'
import { SubscriptionsHandlers } from './http/subscriptions.server'
import { BodyLimit } from './limits.server'
import { LoggerLive } from './logging.server'
import { OriginGuard } from './origin.server'
import { ProbeRoutes } from './probes.server'

const DatabaseHealthCheck = Layer.effect(
  HealthCheck,
  Effect.gen(function* () {
    const database = yield* Database
    return database.ping
  }),
)

/**
 * The dsqr.dev API, probes and request guards, as routes on the app's `HttpRouter`.
 * The app's server entry merges it with its pages, so one router serves both.
 */
export const DotdevApp = Layer.mergeAll(
  HttpApiBuilder.layer(DotdevApi).pipe(Layer.provide([DotdevHealthHandlers, SubscriptionsHandlers])),
  ProbeRoutes.pipe(Layer.provide(DatabaseHealthCheck)),
  OriginGuard,
  BodyLimit,
).pipe(Layer.provide([Database.layer, HttpServer.layerServices]), Layer.provideMerge(LoggerLive))

/** Labs' and Studio's API: health and probes, with the same guards. */
export const AppApp = Layer.mergeAll(
  HttpApiBuilder.layer(AppApi).pipe(Layer.provide(AppHealthHandlers)),
  ProbeRoutes,
  OriginGuard,
  BodyLimit,
).pipe(Layer.provide(HttpServer.layerServices), Layer.provideMerge(LoggerLive))
