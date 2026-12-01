import { firstIssueMessage, SubscribeRequest } from '@dsqr-dotdev/api'
import { Command, Component, Mount, Router, UiSchema } from '@effect/ui'
import { Html, HtmlCommand } from '@effect/ui/html'
import { Effect, Result, Schema, Stream } from 'effect'
import { handle } from '#domain/intro'
import {
  arrival,
  complete,
  echo,
  evaluate,
  links,
  lost,
  manual,
  opening,
  type Output,
  Output as OutputSchema,
  type Place,
  places,
  ps1,
  USER,
} from '#domain/shell'
import portraitAvif from '../assets/portrait.avif'
import portraitWebp from '../assets/portrait.webp'
import { AppNavigation } from '../navigation.ts'
import { AppRoute } from '../routes.ts'

/** The most the transcript keeps; older lines scroll away for good. */
const KEEP = 160
const HISTORY = 50
const FALLBACK = "couldn't subscribe right now. try again soon."

const Entry = Schema.Struct({ id: Schema.Number, output: OutputSchema })
type Entry = typeof Entry.Type

/** The newsletter form `subscribe` prints. Only the newest one is live. */
const SubscribeForm = Schema.Struct({
  id: Schema.NullOr(Schema.Number),
  email: Schema.String,
  status: Schema.Literals(['Idle', 'Sending']),
  problem: Schema.NullOr(Schema.String),
})
type SubscribeForm = typeof SubscribeForm.Type

const TerminalModel = Schema.Struct({
  route: AppRoute,
  entries: Schema.Array(Entry),
  nextId: Schema.Number,
  draft: Schema.String,
  history: Schema.Array(Schema.String),
  /** Which history line Up/Down has recalled, counted back from the newest; null while typing. */
  recall: Schema.NullOr(Schema.Number),
  /** The path a typed `cd` asked the router for, so its arrival isn't echoed twice. */
  awaiting: Schema.NullOr(Schema.String),
  form: SubscribeForm,
})
type TerminalModel = typeof TerminalModel.Type

export const TerminalMessage = UiSchema.TaggedEnum({
  UpdatedDraft: { value: Schema.String },
  SubmittedPrompt: {},
  PressedPromptKey: { key: Schema.String },
  ClickedCommand: { command: Schema.String },
  ChangedRoute: { route: AppRoute },
  UpdatedSubscribeEmail: { value: Schema.String },
  SubmittedSubscribe: {},
  PressedSubscribeEscape: {},
  ClickedLeave: {},
  SucceededSubscribeEmail: {},
  FailedSubscribeEmail: { problem: Schema.String },
})
export type TerminalMessage = typeof TerminalMessage.Type

/** What the terminal tells the room: the reader asked to step back from the screen. */
export const TerminalEvents = UiSchema.TaggedEnum({ RequestedLeave: {} })

/** Sends the address to the API; a rate limit gets its own explanation. */
export class SubscribeEmail extends Command.Service<SubscribeEmail>()('dotdev/SubscribeEmail', {
  args: { email: Schema.String },
  success: TerminalMessage,
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      // The HTTP client loads with the first subscribe, not with the page.
      const { DotdevClient } = yield* Effect.promise(() => import('@dsqr-dotdev/api/client'))
      const client = yield* Effect.service(DotdevClient).pipe(Effect.provide(DotdevClient.layer))
      return ({ email }) =>
        client.subscriptions.subscribe({ payload: { email } }).pipe(
          Effect.match({
            onSuccess: () => TerminalMessage.SucceededSubscribeEmail(),
            onFailure: (error) =>
              TerminalMessage.FailedSubscribeEmail({
                problem: error._tag === 'RateLimited' ? 'too many tries. wait a few minutes and try again.' : FALLBACK,
              }),
          }),
        )
    }),
  )
}

const TerminalInput = Html.ref('TerminalInput', 'input')
const SubscribeInput = Html.ref('SubscribeInput', 'input')

const focus = (ref: typeof TerminalInput) =>
  HtmlCommand.Focus.make({ ref, options: { preventScroll: true } }).pipe(Command.asNoop)

const placeOf = (route: AppRoute): Place | { readonly lost: string } =>
  AppRoute.match(route, {
    Home: () => 'home' as const,
    Blog: () => 'blog' as const,
    About: () => 'about' as const,
    Misc: () => 'misc' as const,
    NotFound: (notFound) => ({ lost: AppRoute.printPath(notFound) }),
  })

const cwdOf = (route: AppRoute) => {
  const place = placeOf(route)
  return typeof place === 'object' ? '~' : places[place].cwd
}

const here = (route: AppRoute): Place => {
  const place = placeOf(route)
  return typeof place === 'object' ? 'home' : place
}

const goTo = (place: Place) => {
  switch (place) {
    case 'home':
      return AppNavigation.Home.push()
    case 'blog':
      return AppNavigation.Blog.push()
    case 'about':
      return AppNavigation.About.push()
    case 'misc':
      return AppNavigation.Misc.push()
  }
}

/** Appends lines, numbering each and keeping only the most recent. */
const print = (model: TerminalModel, outputs: ReadonlyArray<Output>) => {
  if (outputs.length === 0) return { entries: model.entries, nextId: model.nextId }
  const added = outputs.map((output, index) => ({ id: model.nextId + index, output }))
  return { entries: [...model.entries, ...added].slice(-KEEP), nextId: model.nextId + outputs.length }
}

const decodeRequest = Schema.decodeUnknownResult(SubscribeRequest)

/** Checks an address the way the API will: the problem to show, or the address to send. */
const checkEmail = (email: string): { readonly problem: string } | { readonly email: string } => {
  if (email.trim() === '') return { problem: 'enter your email to subscribe.' }
  const parsed = decodeRequest({ email: email.trim() })
  if (Result.isFailure(parsed)) return { problem: (firstIssueMessage(parsed.failure) ?? FALLBACK).toLowerCase() }
  return { email: parsed.success.email }
}

/** What a handler does after changing the Model: navigate, focus the form, or send an address. */
interface Next {
  readonly model: TerminalModel
  readonly go?: Place
  readonly send?: string
  readonly focusForm?: boolean
}

/** One line run as a command: echo it, then print, navigate, clear or open the form. */
const runLine = (model: TerminalModel, line: string): Next => {
  const at = here(model.route)
  const trimmed = line.trim()
  const history =
    trimmed === '' || model.history[model.history.length - 1] === trimmed
      ? model.history
      : [...model.history, trimmed].slice(-HISTORY)
  const outcome = evaluate(trimmed, at, model.history)
  const echoed: TerminalModel = {
    ...model,
    ...print(model, [echo(ps1(cwdOf(model.route)), line), ...outcome.print]),
    draft: '',
    history,
    recall: null,
  }

  switch (outcome.action._tag) {
    case 'None':
      return { model: echoed }
    case 'Clear':
      return { model: { ...echoed, entries: [] } }
    case 'Go': {
      const place = outcome.action.place
      if (place === here(model.route) && typeof placeOf(model.route) !== 'object') {
        return { model: { ...echoed, ...print(echoed, arrival(place)) } }
      }
      return { model: { ...echoed, awaiting: places[place].path }, go: place }
    }
    case 'Subscribe': {
      // A form left open further up is set down first: only the newest is live.
      const settled = settleForm(echoed, { _tag: 'Text', spans: [{ text: 'subscribe: closed.', tone: 'dim' }] })
      const opened: TerminalModel = {
        ...settled,
        ...print(settled, [{ _tag: 'Subscribe' }]),
        form: { id: settled.nextId, email: outcome.action.email ?? '', status: 'Idle', problem: null },
      }
      return outcome.action.email === undefined ? { model: opened, focusForm: true } : submit(opened)
    }
  }
}

const closedForm: SubscribeForm = { id: null, email: '', status: 'Idle', problem: null }

/** Replaces the live form in the transcript with how it ended, so the record outlives the form. */
const settleForm = (model: TerminalModel, output: Output): TerminalModel => {
  const id = model.form.id
  if (id === null) return model
  return {
    ...model,
    entries: model.entries.map((entry) => (entry.id === id ? { id, output } : entry)),
    form: closedForm,
  }
}

/** The Command a `Next` asks for, if any. */
const commandFor = (next: Next) =>
  next.go !== undefined
    ? goTo(next.go).pipe(Command.asNoop)
    : next.send !== undefined
      ? SubscribeEmail.make({ email: next.send })
      : next.focusForm === true
        ? focus(SubscribeInput)
        : undefined

/** Sends the live form's address, or says what's wrong with it. */
const submit = (model: TerminalModel): Next => {
  const form = model.form
  if (form.id === null || form.status !== 'Idle') return { model }
  const checked = checkEmail(form.email)
  if ('problem' in checked) return { model: { ...model, form: { ...form, problem: checked.problem } }, focusForm: true }
  return {
    model: { ...model, form: { ...form, email: checked.email, status: 'Sending', problem: null } },
    send: checked.email,
  }
}

const recallLine = (model: TerminalModel, key: 'ArrowUp' | 'ArrowDown') => {
  const count = model.history.length
  if (count === 0) return undefined
  const current = model.recall
  const next = key === 'ArrowUp' ? Math.min((current ?? -1) + 1, count - 1) : current === null ? null : current - 1
  if (next === null || next < 0) return { recall: null, draft: '' }
  return { recall: next, draft: model.history[count - 1 - next]! }
}

/**
 * Wires the screen to the page. A click on the screen that isn't a link, a control or a
 * selection puts the caret in the prompt; typing anywhere on the page starts a command;
 * new output keeps the transcript scrolled to the bottom unless the reader scrolled up.
 * `active` follows the camera: walking up to the screen focuses the prompt (unless focus
 * is already on the screen), and walking away lets go of it.
 */
const WireTerminal = Mount.makeStream(
  'WireTerminal',
  { args: { active: Schema.Boolean } },
  (node: HTMLElement, args, changes) =>
    Stream.callback<never>(() =>
      Effect.gen(function* () {
        const input = () => node.querySelector<HTMLInputElement>('#terminal-input')
        const scroller = node.querySelector<HTMLElement>('[data-terminal-scroll]')
        let stick = true
        const toBottom = () => {
          if (scroller !== null && stick) scroller.scrollTop = scroller.scrollHeight
        }
        const onScroll = () => {
          if (scroller === null) return
          stick = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 32
        }
        const onClick = (event: MouseEvent) => {
          const target = event.target as Element | null
          if (target === null || target.closest('a, button, input, label') !== null) return
          if (window.getSelection()?.isCollapsed === false) return
          input()?.focus({ preventScroll: true })
        }
        const onKey = (event: KeyboardEvent) => {
          if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
          if (event.key.length !== 1) return
          const active = document.activeElement
          if (
            active instanceof HTMLInputElement ||
            active instanceof HTMLTextAreaElement ||
            active instanceof HTMLSelectElement ||
            (active instanceof HTMLElement && active.isContentEditable) ||
            (event.key === ' ' && active instanceof HTMLButtonElement)
          ) {
            return
          }
          // Focusing during keydown sends this key's character to the prompt.
          input()?.focus({ preventScroll: true })
        }
        // On touch screens focusing would raise the keyboard over the screen the reader came to look at.
        const coarse = window.matchMedia('(pointer: coarse)')
        const follow = (active: boolean) => {
          if (active && !coarse.matches && !node.contains(document.activeElement))
            input()?.focus({ preventScroll: true })
          if (!active && document.activeElement instanceof HTMLElement && node.contains(document.activeElement)) {
            document.activeElement.blur()
          }
        }
        const observer = new MutationObserver(toBottom)
        const resize = new ResizeObserver(toBottom)
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            if (scroller !== null) {
              observer.observe(scroller, { childList: true, subtree: true, characterData: true })
              resize.observe(scroller)
              scroller.addEventListener('scroll', onScroll, { passive: true })
            }
            node.addEventListener('click', onClick)
            document.addEventListener('keydown', onKey)
            toBottom()
          }),
          () =>
            Effect.sync(() => {
              observer.disconnect()
              resize.disconnect()
              scroller?.removeEventListener('scroll', onScroll)
              node.removeEventListener('click', onClick)
              document.removeEventListener('keydown', onKey)
            }),
        )
        let active = args.active
        yield* Stream.runForEach(changes, (next) =>
          Effect.sync(() => {
            if (next.active !== active) follow(next.active)
            active = next.active
          }),
        ).pipe(Effect.forkScoped)
      }),
    ),
)

const toneClass = (tone: string) => `tone-${tone}`

/** A prompt, with `user@host:` in a span narrow screens can drop to save columns. */
const Ps1 = (h: Html.H<TerminalMessage>, prompt: string) =>
  prompt.startsWith(`${USER}:`)
    ? [h.span.class('term-user').children(`${USER}:`), prompt.slice(USER.length + 1)]
    : [prompt]

const run = (command: string) => TerminalMessage.ClickedCommand({ command })

const PROBLEM_ID = 'subscribe-problem'

/** `subscribe`'s form: live while it's the newest, then a quiet record of how it ended. */
const SubscribeView = (h: Html.H<TerminalMessage>, key: string, form: SubscribeForm | null) => {
  if (form === null) return h.p.key(key).class('term-line', 'tone-dim').children('subscribe: closed.')
  const invalid = form.problem !== null
  return h.form
    .key(key)
    .class('term-line', 'term-form')
    .attr('novalidate', '')
    .attr('aria-label', 'Subscribe to new posts')
    .on('submit', TerminalMessage.SubmittedSubscribe(), { preventDefault: true })
    .children(
      h.p.class('term-form-title').children(h.span.attr('aria-hidden', 'true').children('┌ '), 'new posts, by email'),
      h.div.class('term-form-row').children(
        h.label
          .class('term-form-label')
          .attr('for', 'subscribe-email')
          .children('email', h.span.attr('aria-hidden', 'true').children(' ›')),
        h.input
          .ref(SubscribeInput)
          .class('term-field')
          .attrs({
            id: 'subscribe-email',
            type: 'email',
            name: 'email',
            autocomplete: 'email',
            inputmode: 'email',
            spellcheck: 'false',
            enterkeyhint: 'send',
            placeholder: 'name@example.com',
            maxlength: '254',
          })
          .attr('aria-invalid', invalid ? 'true' : undefined)
          .attr('aria-describedby', invalid ? PROBLEM_ID : undefined)
          .attr('readonly', form.status === 'Sending' ? '' : undefined)
          .value(form.email)
          .on('input', ({ value }) => TerminalMessage.UpdatedSubscribeEmail({ value }))
          // Escape closes the form, not the screen.
          .on('keydown', ({ key }) => (key === 'Escape' ? TerminalMessage.PressedSubscribeEscape() : undefined), {
            preventDefault: true,
          }),
        h.button
          .class('term-button')
          .attr('type', 'submit')
          .attr('aria-disabled', form.status === 'Sending' ? 'true' : undefined)
          .children(
            form.status === 'Sending' ? 'sending…' : 'subscribe',
            form.status === 'Sending' ? null : h.span.attr('aria-hidden', 'true').children(' ↵'),
          ),
      ),
      invalid
        ? h.p
            .class('term-form-note', 'tone-error')
            .attrs({ id: PROBLEM_ID, role: 'alert' })
            .children(h.span.class('tone-dim').attr('aria-hidden', 'true').children('└ '), form.problem)
        : h.p.class('term-form-note', 'tone-dim').children('└ new posts only. unsubscribe any time.'),
    )
}

/** One transcript entry. Built again only when the entry, or its live form, changes. */
const EntryView = (h: Html.H<TerminalMessage>, entry: Entry, form: SubscribeForm | null, live: boolean) => {
  const output = entry.output
  const key = String(entry.id)
  // Older output stays clickable but leaves the tab order, so Tab doesn't walk the whole history.
  const tabindex = live ? undefined : '-1'
  switch (output._tag) {
    case 'Echo':
      return h.p
        .key(key)
        .class('term-line', 'term-echo')
        .children(h.span.class('term-ps1').children(Ps1(h, output.prompt)), ' ', output.input)
    case 'Text':
      return h.p
        .key(key)
        .class('term-line')
        .children(
          output.spans.map((part) =>
            part.tone === 'command'
              ? h.button
                  .class('term-run')
                  .attr('type', 'button')
                  .attr('tabindex', tabindex)
                  .on('click', run(part.text))
                  .children(part.text)
              : part.tone === 'plain'
                ? part.text
                : h.span.class(toneClass(part.tone)).children(part.text),
          ),
        )
    case 'Listing':
      return h.ul
        .key(key)
        .class('term-line', 'term-ls')
        .children(
          output.items.map((item) =>
            h.li.children(
              item.kind === 'dir'
                ? h.a
                    .class('term-item', 'term-dir')
                    .attr('href', item.run)
                    .attr('tabindex', tabindex)
                    .children(item.name)
                : h.button
                    .class('term-item', item.kind === 'exec' ? 'term-exec' : 'term-file')
                    .attr('type', 'button')
                    .attr('tabindex', tabindex)
                    .attr('aria-label', item.kind === 'exec' ? `run ${item.name}` : `print ${item.name}`)
                    .on('click', run(item.run))
                    .children(item.name),
            ),
          ),
        )
    case 'Help':
      return h.dl
        .key(key)
        .class('term-line', 'term-help')
        .children(
          manual.flatMap(({ name, usage, about }) => [
            h.dt.children(
              h.button
                .class('term-run')
                .attr('type', 'button')
                .attr('tabindex', tabindex)
                .on('click', run(name))
                .children(usage),
            ),
            h.dd.children(about),
          ]),
          h.dt.class('tone-dim').children('tab'),
          h.dd.children('completes, ↑ ↓ walk history'),
        )
    case 'Links':
      return h.ul
        .key(key)
        .class('term-line', 'term-links')
        .children(
          links.map((link) =>
            h.li.children(
              h.span.class('tone-dim').children(link.label),
              h.a
                .class('term-ext')
                .attr('href', link.href)
                .attr('tabindex', tabindex)
                .attr('rel', link.label === 'email' ? undefined : 'me')
                .children(link.shown),
            ),
          ),
        )
    case 'Portrait':
      return h.figure
        .key(key)
        .class('term-line', 'term-portrait')
        .children(
          h.picture.children(
            h.source.attrs({ srcset: portraitAvif, type: 'image/avif' }),
            h.img.attrs({
              src: portraitWebp,
              alt: `Portrait of ${handle}`,
              width: '480',
              height: '601',
              decoding: 'async',
            }),
          ),
        )
    case 'Fetch':
      return h.div
        .key(key)
        .class('term-line', 'term-fetch')
        .children(
          h.pre.class('term-art').attr('aria-hidden', 'true').children(RACK_ART),
          h.dl.children(
            h.dt.class('term-fetch-title').children(USER),
            h.dd.class('tone-dim', 'term-fetch-rule').attr('aria-hidden', 'true').children('─'.repeat(USER.length)),
            FETCH.flatMap(([name, value]) => [h.dt.children(name), h.dd.children(value)]),
          ),
        )
    case 'Subscribe':
      return SubscribeView(h, key, form)
  }
}

const RACK_ART = [
  '┌──────────┐',
  '│ ▪▪▪▪   ● │',
  '├──────────┤',
  '│ ▪▪▪▪   ● │',
  '├──────────┤',
  '│ ▪▪▪▪   ● │',
  '├──────────┤',
  '│ ▓▓▓▓▓▓▓▓ │',
  '└──────────┘',
].join('\n')

const FETCH: ReadonlyArray<readonly [string, string]> = [
  ['host', 'core-01, aisle 3'],
  ['os', 'nix flakes'],
  ['runtime', 'effect 4 + effect ui'],
  ['shell', 'dsqr-sh, read-only'],
  ['theme', 'purple, always'],
  ['uptime', 'long enough'],
  ['incidents', "c-07 is smoking. it's fine."],
]

const DESCRIBED_BY = 'terminal-help'

/** The newest command's output is live; everything before its echo is history. */
const liveFrom = (entries: ReadonlyArray<Entry>) => {
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index]!
    if (entry.output._tag === 'Echo') return entry.id
  }
  return 0
}

const TerminalDef = Html.component({
  name: 'Terminal',
  props: Schema.Struct({
    initialRoute: AppRoute,
    /** The camera is at the screen: focus the prompt (pointer devices only) or let it go. */
    active: Schema.Boolean,
    /** There's a room to step back into: show the way out. */
    canLeave: Schema.Boolean,
  }),
  model: TerminalModel,
  message: TerminalMessage,
  events: TerminalEvents,
  // A send in flight doesn't survive a reload; the form comes back ready.
  restore: (model: TerminalModel): TerminalModel => ({
    ...model,
    awaiting: null,
    form: model.form.status === 'Sending' ? { ...model.form, status: 'Idle' } : model.form,
  }),
})

const TerminalNoDeps = TerminalDef.make({
  init: ($) => {
    const outputs = opening(placeOf($.props.initialRoute))
    return {
      route: $.props.initialRoute,
      entries: outputs.map((output, id) => ({ id, output })),
      nextId: outputs.length,
      draft: '',
      history: [],
      recall: null,
      awaiting: null,
      form: { id: null, email: '', status: 'Idle', problem: null },
    }
  },
  update: {
    UpdatedDraft: ($, { value }) => $.evolve({ draft: value, recall: null }),
    SubmittedPrompt: ($) => {
      const next = runLine($.model, $.model.draft)
      const command = commandFor(next)
      return command === undefined ? $.evolve(next.model) : $.evolve(next.model).run(command)
    },
    ClickedCommand: ($, { command: line }) => {
      const next = runLine($.model, line)
      const command = commandFor(next)
      return command === undefined ? $.evolve(next.model) : $.evolve(next.model).run(command)
    },
    PressedPromptKey: ($, { key }) => {
      const model = $.model
      if (key === 'Escape') return $.evolve({ draft: '', recall: null })
      if (key === 'ctrl+c') {
        return $.evolve({
          ...print(model, [echo(ps1(cwdOf(model.route)), `${model.draft}^C`)]),
          draft: '',
          recall: null,
        })
      }
      if (key === 'ctrl+l') return $.evolve({ entries: [] })
      if (key === 'ArrowUp' || key === 'ArrowDown') {
        const recalled = recallLine(model, key)
        return recalled === undefined ? model : $.evolve(recalled)
      }
      if (key === 'Tab') {
        const completion = complete(model.draft, here(model.route))
        if (completion.candidates.length === 0) return $.evolve({ draft: completion.line })
        return $.evolve({
          ...print(model, [
            echo(ps1(cwdOf(model.route)), model.draft),
            {
              _tag: 'Text',
              spans: completion.candidates.map((candidate) => ({ text: `${candidate}  `, tone: 'dim' as const })),
            },
          ]),
          draft: completion.line,
        })
      }
      return model
    },
    ChangedRoute: ($, { route }) => {
      const model = $.model
      const place = placeOf(route)
      const path = AppRoute.printPath(route)
      // A link, Back or Forward got here: echo the cd the reader didn't type.
      const typed = model.awaiting === path
      const outputs = [
        ...(typed
          ? []
          : [echo(ps1(cwdOf(model.route)), `cd ${typeof place === 'object' ? place.lost : places[place].cwd}`)]),
        ...(typeof place === 'object' ? lost(place.lost) : arrival(place)),
      ]
      return $.evolve({ route, awaiting: null, ...print(model, outputs) })
    },
    UpdatedSubscribeEmail: ($, { value }) => $.evolve({ form: { ...$.model.form, email: value, problem: null } }),
    SubmittedSubscribe: ($) => {
      const next = submit($.model)
      const command = commandFor(next)
      return command === undefined ? $.evolve(next.model) : $.evolve(next.model).run(command)
    },
    PressedSubscribeEscape: ($) =>
      $.evolve(settleForm($.model, { _tag: 'Text', spans: [{ text: 'subscribe: cancelled.', tone: 'dim' }] })).run(
        focus(TerminalInput),
      ),
    ClickedLeave: ($) => $.emit(TerminalEvents.RequestedLeave()),
    SucceededSubscribeEmail: ($) =>
      $.evolve(
        settleForm($.model, {
          _tag: 'Text',
          spans: [{ text: `✓ ${$.model.form.email} is on the list. thanks for reading.`, tone: 'ok' }],
        }),
      ).run(focus(TerminalInput)),
    FailedSubscribeEmail: ($, { problem }) =>
      $.evolve({ form: { ...$.model.form, status: 'Idle', problem } }).run(focus(SubscribeInput)),
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => TerminalMessage.ChangedRoute({ route })),
  ],
  view: (h, model) => {
    const cwd = cwdOf(model.route)
    return h.section
      .class('terminal')
      .attr('data-terminal', '')
      .attr('aria-label', 'Terminal')
      .onMount(WireTerminal({ active: h.props.active }))
      .children(
        h.header
          .class('term-bar')
          .children(
            h.span.class('term-title').children(`${USER}: ${cwd}`),
            h.props.canLeave
              ? h.button
                  .class('term-leave')
                  .attr('type', 'button')
                  .attr('aria-keyshortcuts', 'Escape')
                  .on('click', TerminalMessage.ClickedLeave())
                  .children(
                    h.kbd.class('term-leave-key').attr('aria-hidden', 'true').children('esc'),
                    h.span.children('back to the room'),
                  )
              : h.span.class('term-status').children(h.span.class('term-led').attr('aria-hidden', 'true'), 'online'),
          ),
        h.div
          .class('term-scroll')
          .attr('data-terminal-scroll', '')
          .children(
            h.div
              .class('term-log')
              .attrs({ role: 'log', 'aria-live': 'polite', 'aria-label': 'Terminal output' })
              .children(
                model.entries.map((entry) =>
                  h.lazy(
                    EntryView,
                    entry,
                    entry.id === model.form.id ? model.form : null,
                    entry.id >= liveFrom(model.entries),
                  ),
                ),
              ),
            h.form
              .class('term-prompt')
              .attr('novalidate', '')
              .on('submit', TerminalMessage.SubmittedPrompt(), { preventDefault: true })
              .children(
                h.label
                  .class('term-ps1')
                  .attr('for', 'terminal-input')
                  .children(
                    h.span.attr('aria-hidden', 'true').children(Ps1(h, ps1(cwd))),
                    h.span.class('visually-hidden').children('Command'),
                  ),
                h.input
                  .ref(TerminalInput)
                  .class('term-input')
                  .attrs({
                    id: 'terminal-input',
                    name: 'command',
                    type: 'text',
                    autocomplete: 'off',
                    autocapitalize: 'none',
                    autocorrect: 'off',
                    spellcheck: 'false',
                    enterkeyhint: 'go',
                    maxlength: '200',
                    'aria-describedby': DESCRIBED_BY,
                  })
                  // While the form is open its field is where to type; one hint at a time.
                  .attr('placeholder', model.form.id !== null ? undefined : 'type help, or click a folder')
                  .value(model.draft)
                  .on('input', ({ value }) => TerminalMessage.UpdatedDraft({ value }))
                  .on(
                    'keydown',
                    ({ key, ctrl, meta, alt, composing }) => {
                      if (composing || meta || alt) return undefined
                      if (ctrl) {
                        const lower = key.toLowerCase()
                        return lower === 'l' || lower === 'c'
                          ? TerminalMessage.PressedPromptKey({ key: `ctrl+${lower}` })
                          : undefined
                      }
                      // Escape clears a half-typed line; on an empty prompt it walks away from the screen.
                      if (key === 'Escape') {
                        return model.draft === '' ? undefined : TerminalMessage.PressedPromptKey({ key })
                      }
                      if (key === 'ArrowUp' || key === 'ArrowDown') {
                        return model.history.length === 0 ? undefined : TerminalMessage.PressedPromptKey({ key })
                      }
                      // An empty prompt lets Tab move focus on, so the keyboard is never trapped here.
                      if (key === 'Tab') {
                        return model.draft.trim() === '' ? undefined : TerminalMessage.PressedPromptKey({ key })
                      }
                      return undefined
                    },
                    { preventDefault: true },
                  ),
              ),
            h.p
              .class('visually-hidden')
              .attr('id', DESCRIBED_BY)
              .children('Type help and press Enter for commands, or cd and a folder name to open a page.'),
          ),
      )
  },
})

/** The shell on the core's monitor: the whole site, as folders. */
export const Terminal = Component.provide(TerminalNoDeps, SubscribeEmail.layer)
export { TerminalNoDeps }
