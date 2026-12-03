import { Command, Mount, Router, UiSchema } from '@effect/ui'
import { Html, HtmlCommand, HtmlSubscription } from '@effect/ui/html'
import { Schema } from 'effect'
import { type Folder, folders } from '#domain/shell'
import { AppNavigation } from '../navigation.ts'
import { Page, PageHeading } from '../pages/Page.ts'
import { AppRoute } from '../routes.ts'
import { site } from '../site.ts'
import { Terminal } from '../terminal/Terminal.ts'
import { RoomEvent, RunServerRoom, Shot } from './RunServerRoom.ts'

const SceneState = Schema.Literals(['Starting', 'Running', 'Unavailable'])

const ServerRoomModel = Schema.Struct({
  scene: SceneState,
  shot: Shot,
  reducedMotion: Schema.Boolean,
  route: AppRoute,
  /** The page last opened. It stays in the DOM after closing, so it can fade back into the glass. */
  page: Schema.NullOr(Schema.Literals(folders)),
})
type ServerRoomModel = typeof ServerRoomModel.Type

export const ServerRoomMessage = UiSchema.TaggedEnum({
  ReportedRoom: { event: RoomEvent },
  ChangedRoute: { route: AppRoute },
  FocusedTerminal: {},
  PressedEscape: {},
  RequestedLeaveTerminal: {},
  ClickedClosePage: {},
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

const folderOf = (route: AppRoute): Folder | null =>
  AppRoute.match(route, {
    Home: () => null,
    Blog: () => 'blog' as const,
    About: () => 'about' as const,
    Misc: () => 'misc' as const,
    NotFound: () => null,
  })

/** Home opens in the aisle, a page opens through the glass, and a wrong path at the screen. */
const shotFor = (route: AppRoute): Shot =>
  route._tag === 'Home' ? 'room' : folderOf(route) === null ? 'console' : 'page'

const closePage = AppNavigation.Home.push().pipe(Command.asNoop)
const focusPage = HtmlCommand.Focus.make({ ref: PageHeading, options: { preventScroll: true } }).pipe(Command.asNoop)

/**
 * Every page: a server room at night with one machine in the middle of the aisle whose
 * monitor runs a shell, and the site's pages are folders on it. Three depths, one axis:
 * the aisle, the screen, and through the glass into a page. The terminal is HTML projected
 * onto the monitor's glass every frame, so it moves with the room; opening a folder pushes
 * the camera into the glass until it fills the window, and the page rises out of it.
 * Escape always steps one depth back out. Without WebGL the terminal and pages still work.
 */
export const ServerRoom = Html.component({
  name: 'ServerRoom',
  props: Schema.Struct({ route: AppRoute }),
  model: ServerRoomModel,
  message: ServerRoomMessage,
  // The scene starts again with the page; only the reader's motion setting carries over.
  restore: (model: ServerRoomModel): ServerRoomModel => ({ ...model, scene: 'Starting' }),
}).make({
  init: ($) => ({
    scene: 'Starting',
    shot: shotFor($.props.route),
    reducedMotion: false,
    route: $.props.route,
    page: folderOf($.props.route),
  }),
  update: {
    ReportedRoom: ($, { event }) => {
      switch (event) {
        case 'Started':
          return $.evolve({ scene: 'Running' })
        case 'Unavailable':
          return $.evolve({ scene: 'Unavailable', shot: $.model.shot === 'page' ? 'page' : 'console' })
        case 'PickedCore':
          return $.model.shot === 'room' ? $.evolve({ shot: 'console' }) : $.model
        case 'PickedRoom':
          return $.model.shot === 'console' ? $.evolve({ shot: 'room' }) : $.model
      }
    },
    ChangedRoute: ($, { route }) => {
      const folder = folderOf(route)
      if (folder !== null) return $.evolve({ route, shot: 'page', page: folder }).run(focusPage)
      // Closing a page steps back to the screen it opened from, not all the way to the aisle.
      const shot = route._tag === 'NotFound' || $.model.shot === 'page' ? 'console' : $.model.shot
      return $.evolve({ route, shot })
    },
    FocusedTerminal: ($) => ($.model.shot === 'room' ? $.evolve({ shot: 'console' }) : $.model),
    PressedEscape: ($) =>
      $.model.shot === 'page'
        ? $.run(closePage)
        : $.model.scene === 'Running' && $.model.shot === 'console'
          ? $.evolve({ shot: 'room' })
          : $.model,
    RequestedLeaveTerminal: ($) =>
      $.model.scene === 'Running' && $.model.shot === 'console' ? $.evolve({ shot: 'room' }) : $.model,
    ClickedClosePage: ($) => $.run(closePage),
    ChangedReducedMotion: ($, { reduce }) => $.evolve({ reducedMotion: reduce }),
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => ServerRoomMessage.ChangedRoute({ route })),
    HtmlSubscription.onMediaQuery('(prefers-reduced-motion: reduce)', (reduce) =>
      ServerRoomMessage.ChangedReducedMotion({ reduce }),
    ),
    // Escape isn't a character key, so it may listen page-wide (WCAG 2.1.4). The terminal
    // takes it first when there's a half-typed line to clear.
    (model.shot === 'page' || (model.scene === 'Running' && model.shot === 'console')) &&
      HtmlSubscription.onDocument('keydown', ({ key, defaultPrevented }) =>
        key === 'Escape' && !defaultPrevented ? ServerRoomMessage.PressedEscape() : undefined,
      ),
  ],
  view: (h, model) => {
    const reading = model.shot === 'page'
    const atScreen = !reading && (model.scene !== 'Running' || model.shot === 'console')
    return h.main
      .class('room')
      .attrs({ id: 'main', 'aria-describedby': DESCRIPTION_ID })
      .attr('data-scene', model.scene)
      .attr('data-shot', model.shot)
      .children(
        // An open page brings its own heading.
        !reading && h.h1.class('visually-hidden').children(headingOf(model.route)),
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
          .attr('inert', reading ? '' : undefined)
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
        // Always here, so opening the first page has a closed layer to transition from.
        h.div
          .class('room-page')
          .attr('inert', reading ? undefined : '')
          .children(model.page === null ? null : Page(h, model.page, ServerRoomMessage.ClickedClosePage())),
      )
  },
})
