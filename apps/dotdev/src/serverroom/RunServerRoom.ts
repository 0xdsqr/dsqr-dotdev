import { Mount } from '@effect/ui'
import { Effect, Queue, Schema, Stream } from 'effect'
import type { ServerRoom } from './room.ts'

/** Where the camera stands: in the aisle, at the screen, or through the glass into a page. */
export const Shot = Schema.Literals(['room', 'console', 'page'])
export type Shot = typeof Shot.Type

/** What the running room reports: it started, the reader clicked the core or the room, or WebGL is gone. */
export const RoomEvent = Schema.Literals(['Started', 'PickedCore', 'PickedRoom', 'Unavailable'])
export type RoomEvent = typeof RoomEvent.Type

/**
 * Runs the three.js room on a canvas for as long as the canvas lives. The camera follows
 * `shot`; `reducedMotion` holds everything still. A browser without WebGL reports
 * `Unavailable` once, and the terminal carries on without the room around it.
 */
export const RunServerRoom = Mount.makeStream(
  'RunServerRoom',
  { args: { shot: Shot, reducedMotion: Schema.Boolean } },
  (node: HTMLCanvasElement, args, changes) =>
    Stream.callback<RoomEvent>(
      Effect.fnUntraced(function* (queue) {
        // three.js loads with the room, after the terminal is already usable.
        const { createServerRoom } = yield* Effect.promise(() => import('./room.ts'))
        const room = yield* Effect.acquireRelease(
          Effect.sync((): ServerRoom | undefined => {
            try {
              return createServerRoom(node, args, {
                picked: () => Queue.offerUnsafe(queue, 'PickedCore'),
                left: () => Queue.offerUnsafe(queue, 'PickedRoom'),
                lost: () => Queue.offerUnsafe(queue, 'Unavailable'),
              })
            } catch {
              return undefined
            }
          }),
          (room) => Effect.sync(() => room?.dispose()),
        )
        if (room === undefined) {
          Queue.offerUnsafe(queue, 'Unavailable')
          return
        }
        Queue.offerUnsafe(queue, 'Started')
        yield* Stream.runForEach(changes, (next) => Effect.sync(() => room.update(next))).pipe(Effect.forkScoped)
      }),
    ),
)
