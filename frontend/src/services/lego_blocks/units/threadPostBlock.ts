// How a post in a threads repository is written, and how it is read back. A
// thread is a GitHub issue and a post is a comment. Sessions share one GitHub
// account, so a session's post says on its first line who wrote it; a post
// without that line is the person's own. `thinkspc threads` writes with this
// and a tab reads with it (through the kit), so there is one format, here.

export const THREAD_PROJECT_LABEL_BLOCK = 'project'
export const THREAD_CHANNEL_LABEL_BLOCK = 'channel'
/** The label on a topic that waits for the person. */
export const threadWaitingLabelBlock = (person: string): string => `waiting for ${person}`

/** What a session's post says of the work on its topic. */
export type ThreadWorkMarkBlock =
  | { step: 'start'; id: string; brief: string | null }
  | { step: 'stop'; id: string }
  | { step: 'result'; id: string; checks: string | null; review: string | null; link: string | null }

export interface ThreadPostBlock {
  /** The session that wrote it; null for the person's own. */
  session: string | null
  /** Whom it asks to look. */
  to: string | null
  text: string
  work: ThreadWorkMarkBlock | null
}

const SESSION_LINE = /^<!-- session:(.+?) -->\s*\*\*.+?\*\*(?: to: (\S+))?[ \t]*\n*/
const WORK_MARK = /^<!-- work:(\{[^\n]*?\}) -->[ \t]*\n*/
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const PULL_REQUEST_OR_COMMIT = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:pull|commit)\/\w+$/
/** What can stand on a post's first line without changing how that line is read. */
const NAME = /^[\w.=-]{1,80}$/
const MARK_WORDS = 300

const words = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim().slice(0, MARK_WORDS) : null)

export const isThreadNameBlock = (name: string): boolean => NAME.test(name)
export const isThreadSessionIdBlock = (id: unknown): id is string => typeof id === 'string' && UUID.test(id)
/** The address of a pull request or a commit on GitHub: the only links a result carries. */
export const isThreadResultLinkBlock = (link: string): boolean => PULL_REQUEST_OR_COMMIT.test(link)

/** The mark a post's words begin with, and the words without it. One that is not as expected stays in the words, where it can be seen. */
function readWorkMark(text: string): { work: ThreadWorkMarkBlock | null; text: string } {
  const found = WORK_MARK.exec(text)
  if (!found) return { work: null, text }
  let data: Record<string, unknown>
  try { data = JSON.parse(found[1]) as Record<string, unknown> } catch { return { work: null, text } }
  const { step, id } = data
  if (!isThreadSessionIdBlock(id)) return { work: null, text }
  const rest = text.slice(found[0].length)
  if (step === 'start') return { work: { step, id, brief: words(data.brief) }, text: rest }
  if (step === 'stop') return { work: { step, id }, text: rest }
  if (step === 'result') {
    const link = words(data.link)
    return { work: { step, id, checks: words(data.checks), review: words(data.review), link: link && isThreadResultLinkBlock(link) ? link : null }, text: rest }
  }
  return { work: null, text }
}

export function readThreadPostBlock(body: string): ThreadPostBlock {
  const line = SESSION_LINE.exec(body)
  // Only a session's: in the person's own post it is just what they wrote.
  const { work, text } = line ? readWorkMark(body.slice(line[0].length)) : { work: null, text: body }
  return {
    session: line?.[1] ?? null,
    to: line?.[2] ?? null,
    // The space of no width that writing puts after @ is not part of the words.
    text: text.replace(/\u200b/g, '').trim(),
    work,
  }
}

/** Word that a session began or stopped: true, but nothing to read. A result is. */
export const isQuietThreadPostBlock = (post: Pick<ThreadPostBlock, 'work'>): boolean => post.work !== null && post.work.step !== 'result'

/** A session's post as it goes to GitHub. */
export function writeThreadPostBlock(post: { session: string; to?: string | null; text: string; work?: ThreadWorkMarkBlock | null }): string {
  // A space of no width after @ keeps a word like @name from notifying whoever has that name on GitHub.
  const quiet = (text: string) => text.replace(/(?<![\w`])@(?=\w)/g, '@\u200b')
  const set = Object.fromEntries(Object.entries(post.work ?? {}).map(([key, value]) => [key, words(value)]).filter(([, value]) => value !== null)) as Record<string, string>
  // "--" and ">" could end the comment the mark is in, so they are written the way JSON also reads.
  const mark = post.work ? `<!-- work:${JSON.stringify(set).replace(/-(?=-)/g, '\\u002d').replace(/>/g, '\\u003e')} -->\n` : ''
  return `<!-- session:${post.session} -->\n**${post.session}**${post.to ? ` to: ${post.to}` : ''}\n\n${mark}${quiet(post.text)}`
}
