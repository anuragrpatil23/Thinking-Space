// How a post in a threads repository is written, and how it is read back. A
// thread is a GitHub issue and a post is a comment. Sessions share one GitHub
// account, so a session's post says on its first line who wrote it; a post
// without that line is the person's own. `thinkspc threads` writes with this
// and a tab reads with it (through the kit), so there is one format, here.

import { toTabDayBlock } from './tabFormatBlock'

export const THREAD_PROJECT_LABEL_BLOCK = 'project'
export const THREAD_CHANNEL_LABEL_BLOCK = 'channel'
/** The label on a topic that waits for the person. */
export const threadWaitingLabelBlock = (person: string): string => `waiting for ${person}`

export interface ThreadWorkStartBlock {
  step: 'start'
  id: string
  brief: string | null
  /** The session it takes the topic over from, by id: that one's time on it ends here. */
  after?: string
  /** It was one of the project's ideas until then, and is one again when the work stops without a result. */
  wasIdea?: true
}
/** What a session's post says of the work on its topic. */
export type ThreadWorkMarkBlock =
  | ThreadWorkStartBlock
  | { step: 'stop'; id: string }
  /** `file`: what was made, by its place in the vault. */
  | { step: 'result'; id: string; checks: string | null; review: string | null; link: string | null; file?: string }
  /** What came back is to be changed: the post's words say how, and `by` who asked, the person or a session that looked at it. */
  | { step: 'fix'; id: string; by: string }
  /** Where the work stands: the post's words are the whole of it, and take the place of the ones before. */
  | { step: 'state'; id: string }
  /** The same, by a session that sets it aside for later. */
  | { step: 'pause'; id: string }
  /** From this day it waits for the person: `2026-12-30`; null takes that back. */
  | { step: 'remind'; id: string; on: string | null }
  | ThreadGiveBlock
  | ThreadPastWorkBlock
/**
 * What the person said this topic may take: a part of the week, a time, or both.
 * Written down by the session they said it to, so it is that session's word: it
 * tells how much is left, and allows nothing by itself.
 */
export interface ThreadGiveBlock { step: 'give'; id: string; share: number | null; until: string | null }
/** A session that did this before there was a topic for it, written down afterwards: it was never on the topic, so it is no spell. */
export interface ThreadPastWorkBlock { step: 'past'; id: string; from: string; until: string }

export interface ThreadPostBlock {
  /** The session that wrote it; null for the person's own. */
  session: string | null
  /** Whom it asks to look. */
  to: string | null
  text: string
  work: ThreadWorkMarkBlock | null
  /** The words of the brief a topic was opened with or a session started from: long, so whoever shows the post folds them. */
  brief?: string
  /** The number of the brief attached to the topic, for one that is a document of its own (GitHub: an issue artifact). */
  briefArtifact?: number
}

const SESSION_LINE = /^<!-- session:(.+?) -->\s*\*\*.+?\*\*(?: to: (\S+))?[ \t]*\n*/
const WORK_MARK = /^<!-- work:(\{[^\n]*?\}) -->[ \t]*\n*/
/** Folded on GitHub as well. Last in a session's post, in one that opens a topic or says that work started. */
const BRIEF = /\n*<details><summary>The brief<\/summary>\n\n([\s\S]*)\n\n<\/details>\s*$/
/** Points at the brief that is attached to the topic. Where a brief's words would be; the link is for who reads on GitHub. */
const BRIEF_ARTIFACT = /\n*<!-- brief:([1-9]\d{0,5}) -->\n(?:\[The brief\]\([^()\s]+\)|The brief is attached\.)\s*$/
/** The most characters GitHub takes in one post. */
export const THREAD_POST_LIMIT_BLOCK = 65_536
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const PULL_REQUEST_OR_COMMIT = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:pull|commit)\/\w+$/
/** What can stand on a post's first line without changing how that line is read. */
const NAME = /^[\w.=-]{1,80}$/
/** The most a mark holds of one thing. */
export const THREAD_MARK_WORDS_BLOCK = 300

const words = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim().slice(0, THREAD_MARK_WORDS_BLOCK) : null)

/** Words as they go to GitHub. A space of no width after @ keeps a word like @name from notifying whoever has that name there, and words that look like the mark of a brief from being read as one. */
export const quietThreadWordsBlock = (text: string): string => text.replace(/(?<![\w`])@(?=\w)/g, '@\u200b').replace(/<!-- brief:/g, '<!-- brief\u200b:')
/** Those words as they were written. */
export const plainThreadWordsBlock = (said: string): string => said.replace(/\u200b/g, '').replace(/\r\n/g, '\n').trim()

export const isThreadNameBlock = (name: string): boolean => NAME.test(name)
export const isThreadSessionIdBlock = (id: unknown): id is string => typeof id === 'string' && UUID.test(id)
/** A session's id, or that of one part of a session that was gone on with later: its record's own id. */
export const isThreadSittingIdBlock = (id: unknown): id is string => typeof id === 'string' && isThreadSessionIdBlock(id.split('::')[0]) && /^[0-9a-f-]+(?:::[\w-]{1,40})?$/.test(id)
const isTime = (at: unknown): at is string => typeof at === 'string' && /^\d{4}-\d\d-\d\dT/.test(at) && !Number.isNaN(Date.parse(at))
/** The address of a pull request or a commit on GitHub: the only links a result carries. */
export const isThreadResultLinkBlock = (link: string): boolean => PULL_REQUEST_OR_COMMIT.test(link)

/** A file's place in the vault, that cannot lead out of it. */
export const isThreadVaultFileBlock = (file: string): boolean =>
  file.length <= THREAD_MARK_WORDS_BLOCK && !/^[/~]|^[a-z]+:|\\/i.test(file) && ![...file].some(letter => letter < ' ') && file.split('/').every(part => part !== '' && part !== '.' && part !== '..') && /\.\w+$/.test(file)
/** A day there is: `2026-12-30`. */
export const isThreadDayBlock = (day: string): boolean => /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day)
export const isThreadShareBlock = (share: number): boolean => share > 0 && share <= 100

/** The mark a post's words begin with, and the words without it. One that is not as expected stays in the words, where it can be seen. */
function readWorkMark(text: string): { work: ThreadWorkMarkBlock | null; text: string } {
  const found = WORK_MARK.exec(text)
  if (!found) return { work: null, text }
  let data: Record<string, unknown>
  try { data = JSON.parse(found[1]) as Record<string, unknown> } catch { return { work: null, text } }
  const { step, id } = data
  const rest = text.slice(found[0].length)
  if (step === 'past' && isThreadSittingIdBlock(id) && isTime(data.from) && isTime(data.until)) return { work: { step, id, from: data.from, until: data.until }, text: rest }
  if (!isThreadSessionIdBlock(id)) return { work: null, text }
  if (step === 'start') {
    return { work: { step, id, brief: words(data.brief), ...(isThreadSessionIdBlock(data.after) ? { after: data.after } : {}), ...(data.wasIdea === 'yes' ? { wasIdea: true as const } : {}) }, text: rest }
  }
  if (step === 'stop' || step === 'pause' || step === 'state') return { work: { step, id }, text: rest }
  if (step === 'fix' && typeof data.by === 'string' && isThreadNameBlock(data.by)) return { work: { step, id, by: data.by }, text: rest }
  if (step === 'remind') return { work: { step, id, on: typeof data.on === 'string' && isThreadDayBlock(data.on) ? data.on : null }, text: rest }
  if (step === 'give') {
    const share = Number(data.share)
    const given: ThreadGiveBlock = { step, id, share: isThreadShareBlock(share) ? share : null, until: isTime(data.until) ? data.until : null }
    return given.share === null && given.until === null ? { work: null, text } : { work: given, text: rest }
  }
  if (step === 'result') {
    const link = words(data.link)
    const file = words(data.file)
    return { work: { step, id, checks: words(data.checks), review: words(data.review), link: link && isThreadResultLinkBlock(link) ? link : null, ...(file && isThreadVaultFileBlock(file) ? { file } : {}) }, text: rest }
  }
  return { work: null, text }
}

export function readThreadPostBlock(body: string): ThreadPostBlock {
  const line = SESSION_LINE.exec(body)
  // Only a session's: in the person's own post it is just what they wrote.
  const { work, text } = line ? readWorkMark(body.slice(line[0].length)) : { work: null, text: body }
  const plain = plainThreadWordsBlock
  const mayHaveBrief = line && (!work || work.step === 'start')
  const attached = mayHaveBrief ? BRIEF_ARTIFACT.exec(text) : null
  const brief = mayHaveBrief && !attached ? BRIEF.exec(text) : null
  const end = (attached ?? brief)?.index
  return {
    session: line?.[1] ?? null,
    to: line?.[2] ?? null,
    text: plain(text.slice(0, end)),
    work,
    ...(brief ? { brief: plain(brief[1]) } : {}),
    ...(attached ? { briefArtifact: Number(attached[1]) } : {}),
  }
}

/** Word that a session began or stopped, or did this long ago: true, but nothing to read. A result is. */
export const isQuietThreadPostBlock = (post: Pick<ThreadPostBlock, 'work'>): boolean => post.work !== null && post.work.step !== 'result'

/** One session's time on a topic. */
export interface ThreadWorkSpellBlock {
  /** The name it posts under. */
  session: string
  /** Its id in Claude Code. */
  id: string
  from: string
  /** Null while it is on it. */
  until: string | null
}
type MarkedPost = Pick<ThreadPostBlock, 'session' | 'work'> & { at: string }

/** Marks that say nothing of who is on it. */
const NO_SPELL: ReadonlySet<ThreadWorkMarkBlock['step']> = new Set(['past', 'give', 'state', 'remind', 'fix'])

/** From when to when each session was on a topic, by the marks in its posts, oldest first. */
export function threadWorkSpellsBlock(posts: readonly MarkedPost[]): ThreadWorkSpellBlock[] {
  const spells: ThreadWorkSpellBlock[] = []
  const end = (at: string, is: (spell: ThreadWorkSpellBlock) => boolean): void => { for (const spell of spells) if (spell.until === null && is(spell)) spell.until = at }
  for (const { session, work, at } of posts) {
    if (!work || !session || NO_SPELL.has(work.step)) continue
    if (work.step === 'start') {
      // The same name with another id is that session opened anew; the one it was will never say that it stopped.
      end(at, spell => spell.id !== work.id && (spell.session === session || spell.id === work.after))
      if (!spells.some(spell => spell.id === work.id && spell.until === null)) spells.push({ session, id: work.id, from: at, until: null })
    } else {
      // A result is often the coordinator's word on a worker's work, so it ends everybody's.
      end(at, spell => work.step === 'result' || spell.id === work.id)
    }
  }
  return spells
}

/** A session's name after @ in the person's words, as the hook that wakes sessions reads it. */
const NAMED = /(?<![\w.])@([\w=-]+)/

type SpokenPost = Pick<ThreadPostBlock, 'session' | 'text' | 'work'>

/** The session that is woken by these words of the person in a topic: the one they name with @, else the one that spoke last. Null when none has. `posts`: what was said before, the opening too, oldest first. */
export const threadHearerBlock = (posts: readonly SpokenPost[], words: string): string | null =>
  NAMED.exec(words)?.[1] ?? posts.filter(({ session }) => session !== null).pop()?.session ?? null

/**
 * The session the person's last words in a topic went to; null when they have
 * not spoken to one. `isLast`: nobody has said anything since, so if that session
 * is closed, nobody has heard them. `isOn`: it is on the topic from then on, until
 * it stops or pauses, brings a result, or another one starts.
 */
export function threadAnsweredBlock(posts: readonly SpokenPost[]): { session: string; isLast: boolean; isOn: boolean } | null {
  const at = posts.map(({ session }) => session).lastIndexOf(null)
  const session = at < 0 ? null : threadHearerBlock(posts.slice(0, at), posts[at].text)
  if (!session) return null
  const since = posts.slice(at + 1)
  const isOff = since.some(({ session: by, work }) => work?.step === 'result' || ((work?.step === 'stop' || work?.step === 'pause') && by === session) || (work?.step === 'start' && by !== session))
  return { session, isLast: since.length === 0, isOn: !isOff }
}

/** The sessions whose usage counts for a share given at `since`: on the topic then or later, or with a mark in it since. One that was done before is on other things now. */
export const threadWorkersSinceBlock = (posts: readonly MarkedPost[], since: string): string[] => [...new Set([
  ...threadWorkSpellsBlock(posts).filter(({ until }) => until === null || until >= since).map(({ id }) => id),
  ...posts.flatMap(({ work, at }) => (work && work.step !== 'past' && at >= since ? [work.id] : [])),
])]

/** What a topic was given last, and when; null when nothing was. */
export function threadGivenBlock(posts: readonly MarkedPost[]): (ThreadGiveBlock & { at: string }) | null {
  const last = posts.map(({ work, at }) => (work?.step === 'give' ? { ...work, at } : null)).filter(given => given !== null).pop()
  return last ?? null
}

/** The post that says where the work on a topic stands now; the ones before it are history. */
export function threadStateBlock<T extends Pick<ThreadPostBlock, 'work'>>(posts: readonly T[]): T | null {
  return posts.filter(({ work }) => work?.step === 'state' || work?.step === 'pause').pop() ?? null
}

/** The day from which a topic waits for the person; null when none was named, or they have spoken in it since that day. */
export function threadRemindOnBlock(posts: readonly (MarkedPost)[]): string | null {
  const last = posts.map(({ work }) => work?.step).lastIndexOf('remind')
  const mark = posts[last]?.work
  const on = mark?.step === 'remind' ? mark.on : null
  // Their own day: in the evening a post is already tomorrow's in UTC.
  return on !== null && posts.slice(last + 1).some(({ session, at }) => session === null && toTabDayBlock(new Date(at)) >= on) ? null : on
}

/** The words a topic was paused with; null when it is not, or was taken up again since. */
export function threadPausedBlock(posts: readonly (MarkedPost & Pick<ThreadPostBlock, 'text'>)[]): string | null {
  const last = posts.filter(({ work }) => work && !NO_SPELL.has(work.step)).pop()
  return last?.work?.step === 'pause' ? last.text : null
}

/**
 * A part of the week's usage the person gives a project's coordinator for its
 * ideas, as a post of theirs in the project's general channel. It is a plain
 * sentence, so it can be typed as well, and it is the only record of it: a
 * later one takes its place. `share` is null for the one that ends it.
 */
export interface ThreadWeekShareBlock { to: string; share: number | null }
const WEEK_SHARE = /^@([\w.=-]+),? work through #ideas with (\d{1,3}) ?% of (?:this|the) week\.?$/im
const WEEK_SHARE_ENDS = /^@([\w.=-]+),? stop working through #ideas\.?$/im

export const writeWeekShareBlock = ({ to, share }: ThreadWeekShareBlock): string =>
  (share === null ? `@${to} Stop working through #ideas.` : `@${to} Work through #ideas with ${share}% of this week.`)

/** The newest share in posts given oldest first. Only the person can give one: a session's post is never read as it. */
export function weekShareInBlock(posts: ReadonlyArray<Pick<ThreadPostBlock, 'session' | 'text'> & { at: string }>): { to: string; share: number; at: string } | null {
  for (const { session, text, at } of [...posts].reverse()) {
    if (session !== null) continue
    if (WEEK_SHARE_ENDS.test(text)) return null
    const given = WEEK_SHARE.exec(text)
    const share = Number(given?.[2])
    if (given && share >= 1 && share <= 100) return { to: given[1], share, at }
  }
  return null
}

/** A session's post as it goes to GitHub. `brief`: its words, or where they are attached; `url` is one GitHub gave. */
export function writeThreadPostBlock(post: { session: string; to?: string | null; text: string; work?: ThreadWorkMarkBlock | null; brief?: string | { number: number; url: string | null } }): string {
  const quiet = quietThreadWordsBlock
  const brief = !post.brief ? ''
    : typeof post.brief === 'string' ? `\n\n<details><summary>The brief</summary>\n\n${quiet(post.brief)}\n\n</details>`
      : `\n\n<!-- brief:${post.brief.number} -->\n${post.brief.url ? `[The brief](${post.brief.url})` : 'The brief is attached.'}`
  const set = Object.fromEntries(Object.entries(post.work ?? {}).map(([key, value]) => [key, words(value === true ? 'yes' : typeof value === 'number' ? String(value) : value)]).filter(([, value]) => value !== null)) as Record<string, string>
  // "--" and ">" could end the comment the mark is in, so they are written the way JSON also reads.
  const mark = post.work ? `<!-- work:${JSON.stringify(set).replace(/-(?=-)/g, '\\u002d').replace(/>/g, '\\u003e')} -->\n` : ''
  return `<!-- session:${post.session} -->\n**${post.session}**${post.to ? ` to: ${post.to}` : ''}\n\n${mark}${quiet(post.text)}${brief}`
}
