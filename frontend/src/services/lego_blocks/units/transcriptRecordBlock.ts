// What a native transcript said, as its lines are read (claudeTranscriptLineBlock, codexTranscriptLineBlock).
// Nothing is decided here about sittings or whose time it was: that needs the whole stream
// (transcriptSittingsBlock).

import type { SessionTokens } from '@/services/lego_blocks/units/aiActivityParserBlock'
import type { CodexLimitReadingBlock } from '@/services/lego_blocks/units/aiLimitShareBlock'
import type { TurnAuthor, TurnFlags } from '@/services/lego_blocks/units/sessionAuthorshipBlock'

/** One turn of the conversation, a tool's result included. */
export interface TranscriptEventBlock {
  ts: number          // unix ms
  isUser: boolean
  body: string        // user message body (empty for assistant events)
  /** The event's own id, when the source emits one (Claude Code puts a `uuid`
   *  on every event; Codex does not). Used to anchor a window's identity to the
   *  message it starts with — see `winSessionId` below. */
  uid?: string
  /** Which Codex event shape produced this user turn: the legacy flat
   *  `user_message` event_msg or the current `item_completed` one. Only set for
   *  user turns, and only used to drop the older shape when both are present. */
  stream?: 'legacy' | 'item'
  /** Transcript flags that inform authorship. Claude Code only; Codex has none. */
  flags?: TurnFlags
  /** Who caused this event. Filled by `resolveAuthorshipBlock` after sorting —
   *  it is a property of the *stream*, not of the line, so it cannot be decided
   *  while reading events one at a time. */
  author?: TurnAuthor
  /** Said in another session, and here only because this one was forked from it. */
  copied?: boolean
  /** The automation that fired this turn, when it names one. */
  automationId?: string
}

/** What one response, or a running total, came to at a moment. */
export interface TokenSampleBlock { ts: number; model?: string; tokens: SessionTokens }
export interface WaitBlock { start: number; end: number; label: string }

export interface TranscriptRecordBlock {
  cwd: string
  sessionId: string
  /** The last model named. */
  model?: string
  aiTitle: string | null
  /** The session's own name (`claude -n <name>`, or `/rename`), written as either of these; the last of each wins. */
  agentName?: string
  customTitle?: string
  /** In the order of the file. */
  events: TranscriptEventBlock[]
  /** So many events at the head are a copy of the session this one was forked from: read for authorship, counted nowhere. */
  copiedEvents: number
  /** Every file the session wrote, and when. */
  fileEdits: Array<{ ts: number; path: string }>
  /** Claude: what each response spent. Codex: the session's running total. */
  usage: TokenSampleBlock[]
  /** Codex writes the account's limit percentages onto its token counts. */
  limitReadings: CodexLimitReadingBlock[]
  /** When a person allowed a tool: there, without a word. */
  touchTimes: number[]
  /** From starting something in the background to being told that it ended. */
  taskWaits: WaitBlock[]
}

export const emptyTranscriptRecordBlock = (): TranscriptRecordBlock => ({
  cwd: '', sessionId: '', aiTitle: null, events: [], copiedEvents: 0, fileEdits: [], usage: [], limitReadings: [], touchTimes: [], taskWaits: [],
})

/** Adds a turn; one without a readable time is left out. */
export function recordTurnBlock(record: TranscriptRecordBlock, time: string, turn: Omit<TranscriptEventBlock, 'ts'>): void {
  const ts = Date.parse(time)
  if (Number.isFinite(ts)) record.events.push({ ts, ...turn })
}

export function numericFieldBlock(obj: Record<string, unknown>, key: string): number {
  const v = obj[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

/** Pull the displayable string content out of a Claude or Codex message body,
 *  which can be a plain string or an array of typed content blocks. Codex uses
 *  `input_text` / `output_text` block types; Claude uses `text`. Tool results,
 *  images, etc. are skipped. */
export function flattenContentBlock(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const block of content) {
    if (typeof block === 'string') {
      parts.push(block)
    } else if (block && typeof block === 'object') {
      const b = block as Record<string, unknown>
      // Lower-cased because Codex's `item_completed` blocks spell the same
      // type with a capital (`Text`) while its response_items use `input_text`.
      const bt = typeof b.type === 'string' ? b.type.toLowerCase() : ''
      if ((bt === 'text' || bt === 'input_text' || bt === 'output_text') &&
          typeof b.text === 'string') {
        parts.push(b.text)
      }
      // skip tool_result, image, function_call, reasoning, etc.
    }
  }
  return parts.join('\n')
}
