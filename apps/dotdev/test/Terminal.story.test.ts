import { Router } from '@effect/ui'
import { HtmlCommand } from '@effect/ui/html'
import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect, Option } from 'effect'
import { AppRoute } from '../src/routes.ts'
import { SubscribeEmail, TerminalEvents, TerminalMessage, TerminalNoDeps } from '../src/terminal/Terminal.ts'

const route = (path: string) => Option.getOrThrow(AppRoute.parse(path))

/** The transcript as plain lines, the way a reader would copy it. */
const lines = (model: { readonly entries: ReadonlyArray<{ readonly output: { readonly _tag: string } }> }) =>
  model.entries.map(({ output }) => {
    const value = output as unknown as Record<string, unknown>
    if (output._tag === 'Echo') return `${value['prompt']} ${value['input']}`
    if (output._tag === 'Text') {
      return (value['spans'] as ReadonlyArray<{ readonly text: string }>).map((span) => span.text).join('')
    }
    return `[${output._tag}]`
  })

const typeLine = (s: { send: (message: TerminalMessage) => unknown }, line: string) => {
  s.send(TerminalMessage.UpdatedDraft({ value: line }))
  s.send(TerminalMessage.SubmittedPrompt())
}

describe('Terminal', () => {
  it.effect('each URL opens on its own folder', () =>
    Effect.gen(function* () {
      const home = yield* Story.make(TerminalNoDeps, { initialRoute: route('/'), active: true, canLeave: true })
      assert.deepStrictEqual(lines(home.model).slice(0, 1), ['0xdsqr@core:~$ whoami'])
      const about = yield* Story.make(TerminalNoDeps, { initialRoute: route('/about'), active: true, canLeave: true })
      assert.include(lines(about.model), '[Portrait]')
      const lost = yield* Story.make(TerminalNoDeps, { initialRoute: route('/nope'), active: true, canLeave: true })
      assert.include(lines(lost.model), 'cd: no such file or directory: /nope')
    }),
  )

  it.effect('cd pushes the route, and the arrival prints once', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(TerminalNoDeps, { initialRoute: route('/'), active: true, canLeave: true })
      typeLine(s, 'cd blog')
      s.expectExact(Router.Push)
      assert.strictEqual(s.model.awaiting, '/blog')
      s.resolve(Router.Push, 'navigated')
      s.send(TerminalMessage.ChangedRoute({ route: route('/blog') }))
      assert.deepStrictEqual(lines(s.model).slice(-3), [
        '0xdsqr@core:~$ cd blog',
        'no posts yet. the first one is being written; subscribe to hear when it lands.',
        '[Listing]',
      ])
      assert.strictEqual(s.model.awaiting, null)
    }),
  )

  it.effect('a link or Back echoes the cd the reader did not type', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(TerminalNoDeps, { initialRoute: route('/'), active: true, canLeave: true })
      s.send(TerminalMessage.ChangedRoute({ route: route('/misc') }))
      assert.include(lines(s.model), '0xdsqr@core:~$ cd ~/misc')
    }),
  )

  it.effect('subscribe prints a form, checks the address, and sends it', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(TerminalNoDeps, { initialRoute: route('/blog'), active: true, canLeave: true })
      typeLine(s, 'subscribe')
      s.expectExact(HtmlCommand.Focus)
      s.resolve(HtmlCommand.Focus, { found: true })
      assert.strictEqual(lines(s.model).at(-1), '[Subscribe]')
      assert.strictEqual(s.model.form.id, s.model.entries.at(-1)?.id, 'the newest form is the live one')

      s.send(TerminalMessage.UpdatedSubscribeEmail({ value: 'nope' }))
      s.send(TerminalMessage.SubmittedSubscribe())
      s.resolve(HtmlCommand.Focus, { found: true })
      assert.isNotNull(s.model.form.problem)
      assert.strictEqual(s.model.form.email, 'nope', 'a bad address stays to be fixed')

      s.send(TerminalMessage.UpdatedSubscribeEmail({ value: 'reader@example.com' }))
      assert.isNull(s.model.form.problem, 'typing clears the complaint')
      s.send(TerminalMessage.SubmittedSubscribe())
      s.expectExact(SubscribeEmail)
      assert.strictEqual(s.model.form.status, 'Sending')
      s.send(TerminalMessage.SubmittedSubscribe())
      assert.lengthOf(s.pending, 1, 'a second submit while sending does nothing')
      s.resolve(SubscribeEmail, TerminalMessage.SucceededSubscribeEmail())
      assert.isNull(s.model.form.id, 'the form is settled')
      assert.strictEqual(lines(s.model).at(-1), '✓ reader@example.com is on the list. thanks for reading.')
      s.resolve(HtmlCommand.Focus, { found: true })
    }),
  )

  it.effect('subscribe takes an address inline, and a failure says why', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(TerminalNoDeps, { initialRoute: route('/'), active: true, canLeave: true })
      typeLine(s, 'subscribe reader@example.com')
      s.expectExact(SubscribeEmail)
      s.resolve(SubscribeEmail, TerminalMessage.FailedSubscribeEmail({ problem: 'too many tries.' }))
      s.resolve(HtmlCommand.Focus, { found: true })
      assert.strictEqual(s.model.form.status, 'Idle')
      assert.strictEqual(s.model.form.problem, 'too many tries.')
    }),
  )

  it.effect('Escape clears a half-typed line; Up and Down walk history', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(TerminalNoDeps, { initialRoute: route('/'), active: true, canLeave: true })
      s.send(TerminalMessage.UpdatedDraft({ value: 'cd mi' }))
      const before = s.model.entries.length
      s.send(TerminalMessage.PressedPromptKey({ key: 'Escape' }))
      assert.strictEqual(s.model.draft, '')
      assert.lengthOf(s.model.entries, before, 'Escape clears quietly')
      s.send(TerminalMessage.UpdatedDraft({ value: 'cd mi' }))
      s.send(TerminalMessage.PressedPromptKey({ key: 'ctrl+c' }))
      assert.strictEqual(lines(s.model).at(-1), '0xdsqr@core:~$ cd mi^C')

      typeLine(s, 'ls')
      typeLine(s, 'help')
      s.send(TerminalMessage.PressedPromptKey({ key: 'ArrowUp' }))
      assert.strictEqual(s.model.draft, 'help')
      s.send(TerminalMessage.PressedPromptKey({ key: 'ArrowUp' }))
      assert.strictEqual(s.model.draft, 'ls')
      s.send(TerminalMessage.PressedPromptKey({ key: 'ArrowDown' }))
      s.send(TerminalMessage.PressedPromptKey({ key: 'ArrowDown' }))
      assert.strictEqual(s.model.draft, '')
    }),
  )

  it.effect('Tab completes, clear wipes, and clicking a command runs it', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(TerminalNoDeps, { initialRoute: route('/'), active: true, canLeave: true })
      s.send(TerminalMessage.UpdatedDraft({ value: 'whoa' }))
      s.send(TerminalMessage.PressedPromptKey({ key: 'Tab' }))
      assert.strictEqual(s.model.draft, 'whoami ')
      typeLine(s, 'clear')
      assert.lengthOf(s.model.entries, 0)
      s.send(TerminalMessage.ClickedCommand({ command: 'links' }))
      assert.deepStrictEqual(lines(s.model), ['0xdsqr@core:~$ links', '[Links]'])
    }),
  )

  it.effect('the way out asks the room to step back; Escape in the form closes only the form', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(TerminalNoDeps, { initialRoute: route('/'), active: true, canLeave: true })
      s.send(TerminalMessage.ClickedLeave()).emitted(TerminalEvents.RequestedLeave())
      typeLine(s, 'subscribe')
      s.resolve(HtmlCommand.Focus, { found: true })
      s.send(TerminalMessage.PressedSubscribeEscape())
      assert.isNull(s.model.form.id)
      assert.strictEqual(lines(s.model).at(-1), 'subscribe: cancelled.')
      s.resolve(HtmlCommand.Focus, { found: true })
    }),
  )

  it.effect('a second subscribe sets the first form down, so only one is live', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(TerminalNoDeps, { initialRoute: route('/'), active: true, canLeave: true })
      typeLine(s, 'subscribe')
      s.resolve(HtmlCommand.Focus, { found: true })
      const first = s.model.form.id
      typeLine(s, 'subscribe')
      s.resolve(HtmlCommand.Focus, { found: true })
      assert.notStrictEqual(s.model.form.id, first)
      const settled = s.model.entries.find((entry) => entry.id === first)
      assert.strictEqual(settled?.output._tag, 'Text')
    }),
  )
})
