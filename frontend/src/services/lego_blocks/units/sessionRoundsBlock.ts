// Rounds: a Claude Code session showed the person something (its SendUserFile
// call), said something about it, and the person answered in that window. Read
// out of the session's transcript, line by line. Nothing here reads a file, asks
// a model or writes: scripts/agent/threadRoundsCommand.ts does the rest.

/** One round as the transcript has it. */
export interface SeenRoundBlock {
  /** The id of the call that showed the first file: it is never kept twice. */
  key: string
  at: string
  /** The last thing said in that turn. */
  says: string
  captions: string[]
  /** The files, by their full path. */
  paths: string[]
}
export type RoundEventBlock =
  | { kind: 'round'; round: SeenRoundBlock }
  /** The person wrote in that window next. `text` is null when it holds something that is not only their own words: then none of it is taken. */
  | { kind: 'answer'; key: string; at: string; text: string | null }

const MOST_SAID = 10_000
const PREVIEW_OF_A_COMMAND = /^\s*(?:[/!]|\[spawned-by)/
/** Pasted text, a command's output, another session's message, the harness's own lines. */
const NOT_THEIR_WORDS = /<\/?(?:pasted_content|system-reminder|cross-session-message|task-notification|command-|local-command|bash-|untrusted)/i
const REMINDER_ONLY = /^\s*<system-reminder>[\s\S]*<\/system-reminder>\s*$/

interface Entry { type?: unknown; timestamp?: unknown; isMeta?: unknown; isSidechain?: unknown; origin?: { kind?: unknown } | null; message?: { content?: unknown } }
type Part = Record<string, unknown> | null

const partsOf = (content: unknown): Part[] => (typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content as Part[] : [])
const textIn = (part: Part): string | null => (part?.type === 'text' && typeof part.text === 'string' ? part.text : null)

/** The person's own words in a message of theirs, or null when it holds anything else. */
export function ownWordsBlock(content: unknown): string | null {
  const texts = partsOf(content).map(textIn).filter((text): text is string => text !== null && !REMINDER_ONLY.test(text))
  const words = texts.join('\n\n').trim()
  return !words || PREVIEW_OF_A_COMMAND.test(words) || NOT_THEIR_WORDS.test(words) ? null : words.slice(0, MOST_SAID)
}

/** Whether a line begins a turn: someone wrote to the session, the person or another one. */
export function startsTurnBlock(line: string): boolean {
  if (!line.includes('"origin"')) return false
  const entry = parse(line)
  return entry?.type === 'user' && entry.isSidechain !== true && typeof entry.origin?.kind === 'string'
}

function parse(line: string): Entry | null {
  try { return JSON.parse(line) as Entry | null } catch { return null }
}

/**
 * What happened in these lines, oldest first. `open`: the key of the round the
 * person has not answered yet, from the lines before; the last one comes back.
 * The end of the lines is the end of a turn.
 */
export function readRoundsBlock(lines: Iterable<string>, open: string | null, lastWords = ''): { events: RoundEventBlock[]; open: string | null } {
  const events: RoundEventBlock[] = []
  let shown: Array<{ id: string; caption: string | null; paths: string[] }> = []
  let said = ''
  let at = ''
  const endTurn = (last = '') => {
    if (shown.length > 0) {
      const captions = shown.flatMap(({ caption }) => caption ?? [])
      const round = { key: shown[0].id, at, says: (said.trim() || last.trim() || captions.join('\n\n')).slice(0, MOST_SAID), captions, paths: shown.flatMap(({ paths }) => paths) }
      events.push({ kind: 'round', round })
      open = round.key
    }
    shown = []
    said = ''
  }

  for (const line of lines) {
    const entry = line.trim() ? parse(line) : null
    if (!entry || entry.isSidechain === true || typeof entry.timestamp !== 'string') continue
    if (entry.type === 'assistant') {
      at = entry.timestamp
      for (const part of partsOf(entry.message?.content)) {
        const text = textIn(part)
        if (text !== null) said = said ? `${said}\n\n${text}` : text
        if (part?.type !== 'tool_use') continue
        // Only what is said after the last thing it did is its answer.
        said = ''
        const input = part.input as { files?: unknown; caption?: unknown } | null
        if (part.name !== 'SendUserFile' || typeof part.id !== 'string' || !Array.isArray(input?.files)) continue
        const paths = input.files.filter((file): file is string => typeof file === 'string' && file.startsWith('/'))
        if (paths.length > 0) shown.push({ id: part.id, caption: typeof input.caption === 'string' && input.caption.trim() ? input.caption.trim() : null, paths })
      }
    } else if (entry.type === 'user') {
      // One that was refused or failed showed nothing.
      for (const part of partsOf(entry.message?.content)) if (part?.type === 'tool_result' && part.is_error === true) shown = shown.filter(({ id }) => id !== part.tool_use_id)
      if (typeof entry.origin?.kind !== 'string') continue
      endTurn()
      if (entry.origin.kind !== 'human' || entry.isMeta === true || open === null) continue
      events.push({ kind: 'answer', key: open, at: entry.timestamp, text: ownWordsBlock(entry.message?.content) })
      open = null
    }
  }
  endTurn(lastWords)
  return { events, open }
}

/** The topics a caption names: "#193", not a part of an address or a word. */
export const topicNumbersInBlock = (captions: readonly string[]): number[] =>
  captions.flatMap(caption => [...caption.matchAll(/(?<![\w/&#])#(\d{1,6})\b/g)].map(match => Number(match[1])))
