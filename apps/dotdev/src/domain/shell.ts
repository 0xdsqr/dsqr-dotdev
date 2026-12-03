import { Schema } from 'effect'
import { handle, intro } from './intro.ts'

/*
 * The shell on the core's terminal: a tiny read-only filesystem whose folders are the
 * site's pages, and the commands that walk it. The shell always sits in home; opening a
 * folder opens its page, through the glass, and closing the page comes back here. Everything
 * here is pure; the Terminal turns an outcome into transcript entries, navigation and the
 * subscribe request.
 */

export const Place = Schema.Literals(['home', 'blog', 'about', 'misc'])
export type Place = typeof Place.Type

/** A folder below home: each one is a page. */
export type Folder = Exclude<Place, 'home'>

export const places: Record<Place, { readonly path: string; readonly cwd: string; readonly title: string }> = {
  home: { path: '/', cwd: '~', title: 'Home' },
  blog: { path: '/blog', cwd: '~/blog', title: 'Blog' },
  about: { path: '/about', cwd: '~/about', title: 'About' },
  misc: { path: '/misc', cwd: '~/misc', title: 'Misc' },
}

export const USER = `${handle}@core`
export const ps1 = (cwd: string) => `${USER}:${cwd}$`

/** How a span is drawn. `command` is clickable and runs its own text. */
export const Tone = Schema.Literals([
  'plain',
  'dim',
  'strong',
  'accent',
  'teal',
  'orange',
  'emerald',
  'indigo',
  'ok',
  'error',
  'command',
])
export type Tone = typeof Tone.Type

export const Span = Schema.Struct({ text: Schema.String, tone: Tone })
export type Span = typeof Span.Type

export const ItemKind = Schema.Literals(['dir', 'file', 'exec'])

/** One name in a listing. A folder links to its page; a file or program runs `run`. */
export const Item = Schema.Struct({ name: Schema.String, kind: ItemKind, run: Schema.String })
export type Item = typeof Item.Type

/** What the transcript holds, without the id the Terminal stamps on each entry. */
export const Output = Schema.Union([
  Schema.TaggedStruct('Echo', { prompt: Schema.String, input: Schema.String }),
  Schema.TaggedStruct('Text', { spans: Schema.Array(Span) }),
  Schema.TaggedStruct('Listing', { items: Schema.Array(Item) }),
  Schema.TaggedStruct('Help', {}),
  Schema.TaggedStruct('Links', {}),
  Schema.TaggedStruct('Portrait', {}),
  Schema.TaggedStruct('Fetch', {}),
  Schema.TaggedStruct('Subscribe', {}),
])
export type Output = typeof Output.Type

const span = (text: string, tone: Tone = 'plain'): Span => ({ text, tone })
const text = (...spans: ReadonlyArray<Span | string>): Output => ({
  _tag: 'Text',
  spans: spans.map((part) => (typeof part === 'string' ? span(part) : part)),
})
const dim = (line: string) => text(span(line, 'dim'))
const error = (line: string) => text(span(line, 'error'))
export const echo = (prompt: string, input: string): Output => ({ _tag: 'Echo', prompt, input })

export const links: ReadonlyArray<{ readonly label: string; readonly href: string; readonly shown: string }> = [
  { label: 'github', href: 'https://github.com/0xdsqr', shown: 'github.com/0xdsqr' },
  { label: 'gitlab', href: 'https://gitlab.com/dave_is_stable', shown: 'gitlab.com/dave_is_stable' },
  { label: 'x', href: 'https://x.com/0xdsqr', shown: 'x.com/0xdsqr' },
  { label: 'linkedin', href: 'https://linkedin.com/in/davedennis93', shown: 'linkedin.com/in/davedennis93' },
  { label: 'email', href: 'mailto:me@dsqr.dev', shown: 'me@dsqr.dev' },
]

/** The commands `help` lists, in order. Others still work; they're just not advertised. */
export const manual: ReadonlyArray<{ readonly name: string; readonly usage: string; readonly about: string }> = [
  { name: 'ls', usage: 'ls', about: 'list what is here' },
  { name: 'cd', usage: 'cd <folder>', about: 'open blog, about or misc' },
  { name: 'cat', usage: 'cat <file>', about: 'print a file' },
  { name: 'whoami', usage: 'whoami', about: 'who keeps this room' },
  { name: 'links', usage: 'links', about: 'where else to find me' },
  { name: 'subscribe', usage: 'subscribe', about: 'get new posts by email' },
  { name: 'fetch', usage: 'fetch', about: 'about this machine' },
  { name: 'clear', usage: 'clear', about: 'wipe the screen' },
]

export const folders: ReadonlyArray<Folder> = ['blog', 'about', 'misc']

/** What `ls` shows. A folder's own listing is a peek inside; opening it opens the page. */
const files: Record<Place, ReadonlyArray<Item>> = {
  home: [
    ...folders.map((place): Item => ({ name: `${place}/`, kind: 'dir', run: places[place].path })),
    { name: 'links.txt', kind: 'file', run: 'cat links.txt' },
    { name: 'subscribe', kind: 'exec', run: 'subscribe' },
  ],
  about: [
    { name: 'readme.md', kind: 'file', run: 'cat readme.md' },
    { name: 'portrait.png', kind: 'file', run: 'cat portrait.png' },
    { name: 'links.txt', kind: 'file', run: 'cat links.txt' },
  ],
  blog: [{ name: 'subscribe', kind: 'exec', run: 'subscribe' }],
  misc: [],
}

const whoami = (): ReadonlyArray<Output> => [
  text(
    span(handle, 'strong'),
    span(' — ', 'dim'),
    ...intro.map((segment) => span(segment.text, segment.tone === undefined ? 'plain' : toneOf(segment.tone))),
  ),
]

const toneOf = (tone: string): Tone => {
  switch (tone) {
    case 'accent':
    case 'teal':
    case 'orange':
    case 'emerald':
    case 'indigo':
      return tone
    default:
      return 'strong'
  }
}

const listing = (place: Place): ReadonlyArray<Output> => {
  const note =
    place === 'blog'
      ? [dim('no posts yet. the first one is being written; subscribe to hear when it lands.')]
      : place === 'misc'
        ? [dim('odds and ends, soon: hardware, nix, and things that are nice to look at.')]
        : []
  return files[place].length === 0 ? note : [...note, { _tag: 'Listing', items: files[place] }]
}

/** Home's listing: what `ls` and `cd ~` print, and what follows a wrong turn. */
export const home = (): ReadonlyArray<Output> => listing('home')

/** A path that is no folder: say so, then show where the reader can go. */
export const lost = (path: string): ReadonlyArray<Output> => [
  error(`cd: no such file or directory: ${path}`),
  ...listing('home'),
]

/**
 * What the screen holds when a URL is first opened. A page's URL opens with the page in
 * front and the shell behind it, already showing the `cd` that opened it.
 */
export const opening = (place: Place | { readonly lost: string }): ReadonlyArray<Output> => {
  if (typeof place === 'object') return [echo(ps1('~'), `cd ${place.lost}`), ...lost(place.lost)]
  const start = [echo(ps1('~'), 'whoami'), ...whoami(), echo(ps1('~'), 'ls'), ...listing('home')]
  return place === 'home' ? start : [...start, echo(ps1('~'), `cd ${place}`)]
}

export type Action =
  | { readonly _tag: 'None' }
  | { readonly _tag: 'Go'; readonly place: Place }
  | { readonly _tag: 'Clear' }
  | { readonly _tag: 'Subscribe'; readonly email: string | undefined }

export interface Outcome {
  readonly print: ReadonlyArray<Output>
  readonly action: Action
}

const none: Action = { _tag: 'None' }
const say = (...print: ReadonlyArray<Output>): Outcome => ({ print, action: none })

/** `blog`, `blog/`, `~/blog`, `/blog`, `./blog` and `../blog` all name the blog. */
export const resolvePlace = (raw: string, from: Place): Place | undefined => {
  const path = raw.trim().replace(/\/+$/, '')
  if (path === '' || path === '~' || path === '/' || path === '-') return 'home'
  if (path === '..') return 'home'
  if (path === '.') return from
  const name = path.replace(/^(~\/|\.\.\/|\.\/|\/)+/, '')
  return (folders as ReadonlyArray<string>).includes(name) ? (name as Place) : undefined
}

const fileNames = ['readme.md', 'links.txt', 'portrait.png'] as const

const cat = (raw: string | undefined): Outcome => {
  if (raw === undefined) return say(error('cat: which file? try: cat links.txt'))
  const name = raw.split('/').pop() ?? raw
  if (name === 'readme.md') return say(...whoami())
  if (name === 'links.txt') return say({ _tag: 'Links' })
  if (name === 'portrait.png') return say({ _tag: 'Portrait' })
  if (resolvePlace(raw, 'home') !== undefined) return say(error(`cat: ${raw}: Is a directory`))
  return say(error(`cat: ${raw}: No such file or directory`), ...hint(name, fileNames))
}

/** Close enough to be a typo: within two edits. */
const distance = (a: string, b: string) => {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]!
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]!
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1))
      previous = current
    }
  }
  return row[b.length]!
}

const hint = (word: string, options: ReadonlyArray<string>): ReadonlyArray<Output> => {
  const best = options
    .map((option) => ({ option, cost: distance(word.toLowerCase(), option) }))
    .filter(({ cost }) => cost <= 2)
    .toSorted((a, b) => a.cost - b.cost)[0]
  return best === undefined ? [] : [text(span('did you mean ', 'dim'), span(best.option, 'command'), span('?', 'dim'))]
}

const commandNames = [...manual.map(({ name }) => name), 'help', 'pwd', 'echo', 'history', 'open']

/** Runs one line. `history` is what ran before it, oldest first. */
export const evaluate = (line: string, at: Place, history: ReadonlyArray<string>): Outcome => {
  const words = line
    .trim()
    .split(/\s+/)
    .filter((word) => word !== '')
  const [name = '', ...args] = words
  const command = name.toLowerCase()
  const first = args[0]

  switch (command) {
    case '':
      return say()
    case 'help':
    case '?':
    case 'man':
      return say({ _tag: 'Help' })
    case 'ls':
    case 'll':
    case 'dir': {
      if (first === undefined) return say(...listing(at))
      const place = resolvePlace(first, at)
      return place === undefined
        ? say(error(`ls: cannot access '${first}': No such file or directory`))
        : say(...listing(place))
    }
    case 'cd':
    case 'open': {
      const place = resolvePlace(first ?? '~', at)
      if (place === undefined) {
        return say(error(`cd: no such file or directory: ${first}`), ...hint(first ?? '', folders))
      }
      if (args.length > 1) return say(error(`${command}: too many arguments`))
      return { print: [], action: { _tag: 'Go', place } }
    }
    case 'cat':
    case 'less':
    case 'more':
      return cat(first)
    case 'whoami':
    case 'about':
      return say(...whoami())
    case 'links':
    case 'contact':
    case 'socials':
      return say({ _tag: 'Links' })
    case 'subscribe':
    case './subscribe':
      return { print: [], action: { _tag: 'Subscribe', email: first } }
    case 'fetch':
    case 'neofetch':
    case 'fastfetch':
    case 'uname':
      return say({ _tag: 'Fetch' })
    case 'clear':
    case 'cls':
      return { print: [], action: { _tag: 'Clear' } }
    case 'pwd':
      return say(text(at === 'home' ? `/home/${handle}` : `/home/${handle}/${at}`))
    case 'echo':
      return say(text(args.join(' ')))
    case 'history':
      return say(
        ...history.map((entry, index) => text(span(String(index + 1).padStart(4, ' '), 'dim'), span(`  ${entry}`))),
      )
    case 'status':
    case 'uptime':
      return say(
        text(span('core-01', 'strong'), span('  up, all systems nominal', 'ok')),
        text(span('c-07   ', 'strong'), span('smoking gently. a ticket has been filed. it is fine.', 'orange')),
      )
    case 'sudo':
      return say(error(`${handle} is not in the sudoers file. This incident will be reported.`))
    case 'exit':
    case 'logout':
      return say(dim('nowhere to log out to. try cd ~'))
    case 'rm':
      return say(error('rm: read-only file system.'))
    case 'vim':
    case 'vi':
    case 'nano':
    case 'emacs':
      return say(dim('this machine is read-only. the editor wars continue elsewhere.'))
    default: {
      // A folder's name on its own opens it, as in a shell with autocd.
      const place = resolvePlace(name, at)
      if (place !== undefined && args.length === 0) return { print: [], action: { _tag: 'Go', place } }
      return say(error(`${name}: command not found`), ...hint(command, [...commandNames, ...folders]))
    }
  }
}

export interface Completion {
  /** The line with the word under the cursor completed as far as it is unambiguous. */
  readonly line: string
  /** Every match, when there's more than one; the Terminal lists them. */
  readonly candidates: ReadonlyArray<string>
}

const commonPrefix = (words: ReadonlyArray<string>) =>
  words.reduce((prefix, word) => {
    let index = 0
    while (index < prefix.length && prefix[index] === word[index]) index++
    return prefix.slice(0, index)
  })

/** Tab: complete the last word against commands, folders or files, depending on where it is. */
export const complete = (line: string, at: Place): Completion => {
  const words = line.split(' ')
  const last = words[words.length - 1] ?? ''
  const head = words.slice(0, -1)
  const command = (head[0] ?? '').toLowerCase()
  const pool =
    head.length === 0
      ? [...manual.map(({ name }) => name), 'help']
      : command === 'cat'
        ? [...fileNames]
        : command === 'cd' || command === 'ls' || command === 'open'
          ? [...folders.map((place) => `${place}/`), ...(at === 'home' ? [] : ['..'])]
          : []
  const matches = pool.filter((option) => option.startsWith(last.toLowerCase()))
  if (matches.length === 0) return { line, candidates: [] }
  if (matches.length === 1) {
    const [match] = matches as [string]
    const suffix = match.endsWith('/') ? '' : ' '
    return { line: [...head, match].join(' ') + suffix, candidates: [] }
  }
  const prefix = commonPrefix(matches)
  return { line: [...head, prefix.length > last.length ? prefix : last].join(' '), candidates: matches }
}
