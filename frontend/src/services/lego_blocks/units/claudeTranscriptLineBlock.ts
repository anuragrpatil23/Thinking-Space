// Reads Claude Code's lines into the record. Every event carries `cwd`, `sessionId` and `timestamp`, and a
// `type`; a user's or an assistant's has `message.content`, a string or an array of typed blocks.
// Which lines come here at all is decided in main: electron/src/lego_blocks/transcriptLineBlock.ts.

import type { SessionTokens } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { isTaskNotificationBlock } from '@/services/lego_blocks/units/sessionAuthorshipBlock'
import {
  flattenContentBlock,
  numericFieldBlock,
  recordTurnBlock,
  type TranscriptRecordBlock,
} from '@/services/lego_blocks/units/transcriptRecordBlock'

type Fields = Record<string, unknown>

/** One response's `usage` as our buckets. The cache writes' lifetime is in a
 *  nested object: 1-hour writes cost 2.0x input, 5-minute ones 1.25x. Without
 *  it, a session on the 1-hour cache comes out some 40% too cheap. */
function claudeUsageTokens(usage: Record<string, unknown>): SessionTokens {
  const detail = usage.cache_creation as Record<string, unknown> | undefined
  return {
    input: numericFieldBlock(usage, 'input_tokens'),
    output: numericFieldBlock(usage, 'output_tokens'),
    cacheRead: numericFieldBlock(usage, 'cache_read_input_tokens'),
    cacheCreation: numericFieldBlock(usage, 'cache_creation_input_tokens'),
    cacheCreation1h: detail ? numericFieldBlock(detail, 'ephemeral_1h_input_tokens') : 0,
  }
}

function largerTokens(a: SessionTokens, b: SessionTokens): SessionTokens {
  return {
    input: Math.max(a.input, b.input),
    output: Math.max(a.output, b.output),
    cacheRead: Math.max(a.cacheRead, b.cacheRead),
    cacheCreation: Math.max(a.cacheCreation, b.cacheCreation),
    cacheCreation1h: Math.max(a.cacheCreation1h ?? 0, b.cacheCreation1h ?? 0),
  }
}

/** Tool names whose `input.file_path` (or `notebook_path`) names a file the
 *  session wrote — the file-edit provenance behind the vault-graph session
 *  lens. Reads and other tools don't mutate notes, so they're ignored. */
const FILE_EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

/** Resolve a tool-call path to absolute form. Claude Code writes absolute
 *  `file_path`s in practice; the relative branch is belt-and-braces so a rare
 *  relative path doesn't silently drop (it's joined against the session cwd). */
function resolveEditPath(raw: string, cwd: string): string {
  if (raw.startsWith('/') || /^[A-Za-z]:[\\/]/.test(raw)) return raw
  if (cwd) return `${cwd.replace(/\/+$/, '')}/${raw.replace(/^\.\//, '')}`
  return raw
}

/** Pull absolute file paths out of an assistant message's `tool_use` blocks —
 *  only the mutating tools (Edit/Write/MultiEdit/NotebookEdit) count. Returns
 *  [] for message bodies that carry no file edits. */
function extractEditedPaths(content: unknown, cwd: string): string[] {
  if (!Array.isArray(content)) return []
  const out: string[] = []
  for (const block of content) {
    if (!block || typeof block !== 'object') continue
    const b = block as Record<string, unknown>
    if (b.type !== 'tool_use' || typeof b.name !== 'string') continue
    if (!FILE_EDIT_TOOLS.has(b.name)) continue
    const input = b.input as Record<string, unknown> | undefined
    if (!input) continue
    const raw =
      (typeof input.file_path === 'string' && input.file_path) ||
      (typeof input.notebook_path === 'string' && input.notebook_path) ||
      ''
    if (raw) out.push(resolveEditPath(raw, cwd))
  }
  return out
}

/** First line of a tool_use's own description of itself, for a wait label. */
function launchLabel(input: Record<string, unknown> | undefined): string {
  if (!input) return 'background task'
  const pick = (k: string) => (typeof input[k] === 'string' ? (input[k] as string).trim() : '')
  const raw = pick('description') || pick('command') || pick('prompt') || 'background task'
  return raw.split('\n')[0].slice(0, 80)
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/** Takes Claude Code's events one after another. */
export function claudeLinesBlock(record: TranscriptRecordBlock): (event: Fields) => void {
  // One response can be written as SEVERAL assistant lines (a `thinking` block and a `tool_use` block land on
  // separate lines), each with the `usage` of that one response. So there is one sample per response, by
  // `requestId` (or the message id). An early line can carry the count as it stood then, so the sample keeps the
  // largest number each bucket reached.
  const usageByResponse = new Map<string, { tokens: SessionTokens }>()
  const askedAt = new Map<string, number>()
  /** Background launches by tool_use id, closed by the `<task-notification>` that names the same id. */
  const launches = new Map<string, { ts: number; label: string }>()
  // A forked session's file opens with a copy of the session it left. Claude Code marks each copied response with
  // the session that made it (`requestSessionId`): the copy reaches to the last marked one and its tools' results.
  let isCopyOpen = false

  const takeUser = (event: Fields, time: string) => {
    const body = flattenContentBlock((event.message as Fields | undefined)?.content)
    // A tool's result arrives here with an empty body and still is a turn on the clock: authorship reads it as a
    // continuation, not as the person speaking.
    recordTurnBlock(record, time, {
      isUser: true,
      body,
      uid: typeof event.uuid === 'string' ? event.uuid : undefined,
      flags: {
        isSidechain: event.isSidechain === true,
        isMeta: event.isMeta === true,
        ...(typeof event.turnOrigin === 'string' ? { turnOrigin: event.turnOrigin } : {}),
        ...(event.isCompactSummary === true ? { isCompactSummary: true } : {}),
      },
    })
    if (isCopyOpen && !body.trim()) record.copiedEvents = record.events.length
    else isCopyOpen = false

    // Claude Code writes `permissionDecision.source: "user_*"` on the tool's result, but the click happened when
    // the tool was asked for: the result can come an hour later, when the tool was a download.
    const decision = event.permissionDecision as Fields | undefined
    if (typeof decision?.source === 'string' && decision.source.startsWith('user')) {
      const asked = typeof event.sourceToolAssistantUUID === 'string' ? askedAt.get(event.sourceToolAssistantUUID) : undefined
      const at = asked ?? Date.parse(time)
      if (Number.isFinite(at)) record.touchTimes.push(at)
    }

    if (!isTaskNotificationBlock(body)) return
    const id = /<tool-use-id>\s*([^<\s]+)\s*<\/tool-use-id>/.exec(body)?.[1]
    const launch = id ? launches.get(id) : undefined
    const end = Date.parse(time)
    if (launch && Number.isFinite(end)) {
      record.taskWaits.push({ start: launch.ts, end, label: launch.label })
      launches.delete(id!)
    }
  }

  const takeUsage = (event: Fields, message: Fields, ts: number) => {
    const tokens = claudeUsageTokens(message.usage as Fields)
    const response = [event.requestId, message.id].find((id): id is string => typeof id === 'string' && id !== '')
    const counted = response !== undefined ? usageByResponse.get(response) : undefined
    if (counted) {
      counted.tokens = largerTokens(counted.tokens, tokens)
      return
    }
    // The model on THIS response, not the session's last: a Haiku subagent's turn is not priced as its coordinator's.
    const sample = { ts, model: typeof message.model === 'string' ? message.model : undefined, tokens }
    record.usage.push(sample)
    if (response !== undefined) usageByResponse.set(response, sample)
  }

  const takeAssistant = (event: Fields, time: string) => {
    const isCopied = typeof event.requestSessionId === 'string' && event.requestSessionId !== '' && event.requestSessionId !== event.sessionId
    const message = event.message as Fields | undefined
    if (typeof message?.model === 'string') record.model = message.model
    const ts = Date.parse(time)
    if (Number.isFinite(ts)) {
      if (message?.usage && !isCopied) takeUsage(event, message, ts)
      if (typeof event.uuid === 'string') askedAt.set(event.uuid, ts)
      for (const block of Array.isArray(message?.content) ? message.content as Array<Fields | null> : []) {
        if (block?.type !== 'tool_use' || typeof block.id !== 'string') continue
        const input = block.input as Fields | undefined
        // Only launches that report back by notification can close a wait.
        if (input?.run_in_background === true || block.name === 'Agent' || block.name === 'Task') {
          launches.set(block.id, { ts, label: launchLabel(input) })
        }
      }
      if (!isCopied) for (const path of extractEditedPaths(message?.content, record.cwd)) record.fileEdits.push({ ts, path })
    }
    recordTurnBlock(record, time, { isUser: false, body: '', uid: typeof event.uuid === 'string' ? event.uuid : undefined })
    isCopyOpen = isCopied
    if (isCopied) record.copiedEvents = record.events.length
  }

  return (event) => {
    if (!record.cwd && typeof event.cwd === 'string') record.cwd = event.cwd
    if (!record.sessionId && typeof event.sessionId === 'string') record.sessionId = event.sessionId
    const time = typeof event.timestamp === 'string' ? event.timestamp : ''
    // The titles have no time: every sitting of the file shares them.
    switch (event.type) {
      case 'ai-title': record.aiTitle = textOf(event.aiTitle) || record.aiTitle; break
      case 'agent-name': record.agentName = textOf(event.agentName) || record.agentName; break
      case 'custom-title': record.customTitle = textOf(event.customTitle) || record.customTitle; break
      case 'user': takeUser(event, time); break
      case 'assistant': takeAssistant(event, time); break
    }
  }
}
