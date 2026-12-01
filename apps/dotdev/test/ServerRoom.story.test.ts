import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect, Option } from 'effect'
import { AppRoute } from '../src/routes.ts'
import { ServerRoom, ServerRoomMessage } from '../src/serverroom/ServerRoom.ts'

const route = (path: string) => Option.getOrThrow(AppRoute.parse(path))

describe('ServerRoom', () => {
  it.effect('home opens in the aisle; a linked page opens at the screen', () =>
    Effect.gen(function* () {
      const home = yield* Story.make(ServerRoom, { route: route('/') })
      assert.strictEqual(home.model.shot, 'room')
      const about = yield* Story.make(ServerRoom, { route: route('/about') })
      assert.strictEqual(about.model.shot, 'console')
    }),
  )

  it.effect('clicking the core or focusing the terminal walks up; Escape and the room walk back', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(ServerRoom, { route: route('/') })
      s.send(ServerRoomMessage.ReportedRoom({ event: 'Started' }))
      assert.strictEqual(s.model.scene, 'Running')
      s.send(ServerRoomMessage.ReportedRoom({ event: 'PickedCore' }))
      assert.strictEqual(s.model.shot, 'console')
      s.send(ServerRoomMessage.PressedEscape())
      assert.strictEqual(s.model.shot, 'room')
      s.send(ServerRoomMessage.FocusedTerminal())
      assert.strictEqual(s.model.shot, 'console')
      s.send(ServerRoomMessage.ReportedRoom({ event: 'PickedRoom' }))
      assert.strictEqual(s.model.shot, 'room')
    }),
  )

  it.effect('without WebGL the terminal stands alone, and Escape has nowhere to go', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(ServerRoom, { route: route('/') })
      s.send(ServerRoomMessage.ReportedRoom({ event: 'Unavailable' }))
      assert.deepStrictEqual([s.model.scene, s.model.shot], ['Unavailable', 'console'])
      s.send(ServerRoomMessage.PressedEscape())
      assert.strictEqual(s.model.shot, 'console')
    }),
  )

  it.effect('follows the reduced-motion setting', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(ServerRoom, { route: route('/') })
      s.send(ServerRoomMessage.ChangedReducedMotion({ reduce: true }))
      assert.isTrue(s.model.reducedMotion)
    }),
  )
})
