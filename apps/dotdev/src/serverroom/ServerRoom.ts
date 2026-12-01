import { Mount, UiSchema } from '@effect/ui'
import { Html, HtmlSubscription } from '@effect/ui/html'
import { Schema } from 'effect'
import { AppRoute } from '../routes.ts'
import { site } from '../site.ts'
import { Terminal } from '../terminal/Terminal.ts'
import { RoomEvent, RunServerRoom, Shot } from './RunServerRoom.ts'

const SceneState = Schema.Literals(['Starting', 'Running', 'Unavailable'])

const ServerRoomModel = Schema.Struct({ scene: SceneState, shot: Shot, reducedMotion: Schema.Boolean })
type ServerRoomModel = typeof ServerRoomModel.Type

export const ServerRoomMessage = UiSchema.TaggedEnum({
  ReportedRoom: { event: RoomEvent },
  FocusedTerminal: {},
  PressedEscape: {},
  RequestedLeaveTerminal: {},
  ChangedReducedMotion: { reduce: Schema.Boolean },
})

const DESCRIPTION_ID = 'server-room-description'

/** The page's heading: where the reader is, for assistive tech and the outline. */
const headingOf = (route: AppRoute) =>
  AppRoute.match(route, {
    Home: () => site.name,
    Blog: () => `Blog — ${site.name}`,
    About: () => `About — ${site.name}`,
    Misc: () => `Misc — ${site.name}`,
    NotFound: () => `Page not found — ${site.name}`,
  })

/** The home page opens in the aisle; a page someone linked to opens at the screen. */
const shotFor = (route: AppRoute): Shot => (route._tag === 'Home' ? 'room' : 'console')

/**
 * Every page: a server room at night with one machine in the middle of the aisle whose
 * monitor runs a shell, and the site's pages are folders on it. The terminal is HTML
 * projected onto the monitor's glass every frame, so it moves with the room. Clicking the
 * machine, focusing the terminal or just typing walks up to the screen; Escape or a click
 * on the room walks back. Without WebGL the terminal stands on its own.
 */
export const ServerRoom = Html.component({
  name: 'ServerRoom',
  props: Schema.Struct({ route: AppRoute }),
  model: ServerRoomModel,
  message: ServerRoomMessage,
  // The scene starts again with the page; only the reader's motion setting carries over.
  restore: (model: ServerRoomModel): ServerRoomModel => ({ ...model, scene: 'Starting' }),
}).make({
  init: ($) => ({ scene: 'Starting', shot: shotFor($.props.route), reducedMotion: false }),
  update: {
    ReportedRoom: ($, { event }) => {
      switch (event) {
        case 'Started':
          return $.evolve({ scene: 'Running' })
        case 'Unavailable':
          return $.evolve({ scene: 'Unavailable', shot: 'console' })
        case 'PickedCore':
          return $.evolve({ shot: 'console' })
        case 'PickedRoom':
          return $.evolve({ shot: 'room' })
      }
    },
    FocusedTerminal: ($) => ($.model.shot === 'console' ? $.model : $.evolve({ shot: 'console' })),
    PressedEscape: ($) =>
      $.model.scene === 'Running' && $.model.shot === 'console' ? $.evolve({ shot: 'room' }) : $.model,
    RequestedLeaveTerminal: ($) =>
      $.model.scene === 'Running' && $.model.shot === 'console' ? $.evolve({ shot: 'room' }) : $.model,
    ChangedReducedMotion: ($, { reduce }) => $.evolve({ reducedMotion: reduce }),
  },
  subscriptions: ({ model }) => [
    HtmlSubscription.onMediaQuery('(prefers-reduced-motion: reduce)', (reduce) =>
      ServerRoomMessage.ChangedReducedMotion({ reduce }),
    ),
    // Escape isn't a character key, so it may listen page-wide (WCAG 2.1.4). The terminal
    // takes it first when there's a half-typed line to clear.
    model.scene === 'Running' &&
      model.shot === 'console' &&
      HtmlSubscription.onDocument('keydown', ({ key, defaultPrevented }) =>
        key === 'Escape' && !defaultPrevented ? ServerRoomMessage.PressedEscape() : undefined,
      ),
  ],
  view: (h, model) => {
    const atScreen = model.scene !== 'Running' || model.shot === 'console'
    return h.main
      .class('room')
      .attrs({ id: 'main', 'aria-describedby': DESCRIPTION_ID })
      .attr('data-scene', model.scene)
      .attr('data-shot', model.shot)
      .children(
        h.h1.class('visually-hidden').children(headingOf(h.props.route)),
        h.p
          .class('visually-hidden')
          .attr('id', DESCRIPTION_ID)
          .children(
            'An animated server room in purple light. Rows of racks blink down a long aisle, and in the middle stands one machine whose screen runs a terminal. Its folders are the pages of this site.',
          ),
        model.scene !== 'Unavailable' &&
          h.canvas
            .class('room-canvas')
            .attr('aria-hidden', 'true')
            .onMount(
              RunServerRoom({ shot: model.shot, reducedMotion: model.reducedMotion }).pipe(
                Mount.map((event) => ServerRoomMessage.ReportedRoom({ event })),
              ),
            ),
        h.div
          .class('room-stage')
          .on('focusin', () => ServerRoomMessage.FocusedTerminal())
          .children(
            h.div
              .class('room-screen')
              .attr('data-room-screen', '')
              .children(
                Terminal(h, {
                  props: {
                    initialRoute: h.props.route,
                    active: atScreen,
                    canLeave: model.scene === 'Running' && model.shot === 'console',
                  },
                  onEmit: { RequestedLeave: () => ServerRoomMessage.RequestedLeaveTerminal() },
                }),
              ),
          ),
      )
  },
})
