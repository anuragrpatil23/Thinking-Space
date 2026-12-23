// A round: what a session showed the person about a topic in its window, what it said, and what
// they answered there. Kept in this computer's copy of the threads repository, which git ignores:
// `rounds/<topic>/<id>.json` with its files beside it. `thinkspc threads round` writes them
// (scripts/agent/threadRoundsStore.ts); the page reads them as files of a linked code folder.
// Here is only their form, checked again by whoever reads: any program could have changed them.

export const THREAD_ROUNDS_FOLDER_BLOCK = 'rounds'

export interface ThreadRoundFileBlock {
  /** As the session called it. */
  name: string
  /** `other`: only its name is known, because it was gone, was of a kind that is not kept, or went to the Trash. */
  kind: 'picture' | 'page' | 'other'
  /** Its name in the topic's folder; null for `other`. */
  kept: string | null
}

export interface ThreadRoundBlock {
  id: string
  at: string
  /** The name the session goes by. */
  by: string
  says: string
  files: ThreadRoundFileBlock[]
  /** What the person wrote in that window next. */
  answer: { at: string; text: string } | null
}

export const MOST_ROUND_FILES_BLOCK = 20
const ID = /^\d{8}T\d{6}-[A-Za-z0-9_]{1,80}$/

const words = (value: unknown): string => (typeof value === 'string' ? value : '')
const isTime = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value))

/** By the end of its name: a picture or page can be kept, anything else only named. SVG can hold script. */
export const threadRoundKindBlock = (name: string): ThreadRoundFileBlock['kind'] =>
  (/\.(?:png|jpe?g|gif|webp)$/i.test(name) ? 'picture' : /\.html?$/i.test(name) ? 'page' : 'other')

/** The name a file is kept under. */
export const keptRoundNameBlock = (id: string, index: number, name: string): string =>
  `${id}-${index + 1}${(/\.[a-z0-9]{1,8}$/i.exec(name)?.[0] ?? '').toLowerCase().replace(/^\.htm$/, '.html')}`

export const threadRoundIdBlock = (at: string, key: string): string => `${new Date(at).toISOString().replace(/[-:]|\.\d+Z$/g, '')}-${key}`

/** The rounds in a topic's folder, by the names of its files, oldest first. */
export const threadRoundIdsBlock = (names: string[]): string[] => names.flatMap(name => (name.endsWith('.json') && ID.test(name.slice(0, -5)) ? [name.slice(0, -5)] : [])).sort()

/** When a round was, from its id alone. */
export const threadRoundTimeBlock = (id: string): string => id.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)-.*$/, '$1-$2-$3T$4:$5:$6Z')

export const threadRoundTopicBlock = (name: string): number | null => (/^[1-9]\d{0,5}$/.test(name) ? Number(name) : null)

/** A round as it was written, or null when it is none. A file counts only under the very name it would have been given. */
export function readThreadRoundBlock(id: string, text: string): ThreadRoundBlock | null {
  let data: Record<string, unknown> | null
  try { data = JSON.parse(text) as Record<string, unknown> | null } catch { return null }
  if (!ID.test(id) || !data || !isTime(data.at)) return null
  const files = (Array.isArray(data.files) ? data.files as Array<Record<string, unknown> | null> : []).slice(0, MOST_ROUND_FILES_BLOCK)
  const answer = data.answer as { at?: unknown; text?: unknown } | null | undefined
  return {
    id,
    at: data.at,
    by: words(data.by),
    says: words(data.says),
    files: files.map((file, index) => {
      const kept = words(file?.kept)
      const kind = kept !== '' && kept === keptRoundNameBlock(id, index, kept) ? threadRoundKindBlock(kept) : 'other'
      return { name: words(file?.name) || 'A file', kind, kept: kind === 'other' ? null : kept }
    }),
    answer: answer && isTime(answer.at) && words(answer.text) ? { at: answer.at, text: words(answer.text) } : null,
  }
}
