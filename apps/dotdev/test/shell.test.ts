import { assert, describe, it } from '@effect/vitest'
import { complete, evaluate, opening, resolvePlace } from '../src/domain/shell.ts'

const texts = (outputs: ReturnType<typeof evaluate>['print']) =>
  outputs.flatMap((output) => (output._tag === 'Text' ? [output.spans.map((span) => span.text).join('')] : []))

describe('shell', () => {
  it('names a folder however a shell would', () => {
    for (const path of ['blog', 'blog/', '~/blog', '/blog', './blog', '../blog']) {
      assert.strictEqual(resolvePlace(path, 'about'), 'blog', path)
    }
    assert.strictEqual(resolvePlace('..', 'blog'), 'home')
    assert.strictEqual(resolvePlace('.', 'misc'), 'misc')
    assert.strictEqual(resolvePlace('nope', 'home'), undefined)
  })

  it('cd, open and a bare folder name all navigate', () => {
    assert.deepStrictEqual(evaluate('cd about', 'home', []).action, { _tag: 'Go', place: 'about' })
    assert.deepStrictEqual(evaluate('open misc/', 'home', []).action, { _tag: 'Go', place: 'misc' })
    assert.deepStrictEqual(evaluate('blog', 'home', []).action, { _tag: 'Go', place: 'blog' })
    assert.deepStrictEqual(evaluate('cd', 'blog', []).action, { _tag: 'Go', place: 'home' })
  })

  it('a typo gets an error and a clickable guess', () => {
    const outcome = evaluate('cd abuot', 'home', [])
    assert.deepStrictEqual(outcome.action, { _tag: 'None' })
    assert.deepStrictEqual(texts(outcome.print), ['cd: no such file or directory: abuot', 'did you mean about?'])
    const guess = outcome.print[1]
    assert.isTrue(
      guess?._tag === 'Text' && guess.spans.some((span) => span.tone === 'command' && span.text === 'about'),
    )
    assert.deepStrictEqual(texts(evaluate('hlep', 'home', []).print), ['hlep: command not found', 'did you mean help?'])
  })

  it('subscribe asks for an address, or takes one inline', () => {
    assert.deepStrictEqual(evaluate('subscribe', 'home', []).action, { _tag: 'Subscribe', email: undefined })
    assert.deepStrictEqual(evaluate('subscribe a@b.co', 'home', []).action, { _tag: 'Subscribe', email: 'a@b.co' })
  })

  it('cat prints the files the listings show', () => {
    assert.strictEqual(evaluate('cat links.txt', 'home', []).print[0]?._tag, 'Links')
    assert.strictEqual(evaluate('cat about/portrait.png', 'home', []).print[0]?._tag, 'Portrait')
    assert.deepStrictEqual(texts(evaluate('cat blog', 'home', []).print), ['cat: blog: Is a directory'])
  })

  it('history numbers what ran before', () => {
    assert.deepStrictEqual(texts(evaluate('history', 'home', ['ls', 'help']).print), ['   1  ls', '   2  help'])
  })

  it('tab completes commands, folders and files, and lists the choices when ambiguous', () => {
    assert.deepStrictEqual(complete('hel', 'home'), { line: 'help ', candidates: [] })
    assert.deepStrictEqual(complete('cd ab', 'home'), { line: 'cd about/', candidates: [] })
    assert.deepStrictEqual(complete('cat l', 'home'), { line: 'cat links.txt ', candidates: [] })
    assert.deepStrictEqual(complete('c', 'home'), { line: 'c', candidates: ['cd', 'cat', 'clear'] })
    assert.deepStrictEqual(complete('zz', 'home'), { line: 'zz', candidates: [] })
  })

  it('every page opens with something to read, and a lost path says so', () => {
    assert.strictEqual(opening('home')[0]?._tag, 'Echo')
    assert.strictEqual(
      opening('home').some((output) => output._tag === 'Listing'),
      true,
    )
    assert.deepStrictEqual(texts(opening({ lost: '/nope' })), ['cd: no such file or directory: /nope'])
    for (const place of ['blog', 'about', 'misc'] as const) {
      const last = opening(place).at(-1)
      assert.isTrue(last?._tag === 'Echo' && last.input === `cd ${place}`, `${place} ends at the cd that opened it`)
    }
  })
})
