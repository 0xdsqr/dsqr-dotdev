import { ByteSize, Effect } from 'effect'
import { HttpIncomingMessage, HttpRouter } from 'effect/http'

/** Every API body is a small JSON document; anything larger is refused with 413 before it is buffered. */
export const MAX_BODY_SIZE = ByteSize.bytes(4096)

export const BodyLimit = HttpRouter.use((router) =>
  router.addGlobalMiddleware((httpEffect) =>
    Effect.provideService(httpEffect, HttpIncomingMessage.MaxBodySize, MAX_BODY_SIZE),
  ),
)
