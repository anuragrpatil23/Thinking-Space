// A transcript's items as the rows it is read in: runs of tools folded, long pauses named; and what a row says.

import { formatTabTimeBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import type { TranscriptItemBlock, TranscriptToolBlock } from '@/services/lego_blocks/units/parseTranscriptEventsBlock'

/** A pause long enough to read as "came back to it later". */
const GAP_MS = 20 * 60_000

export const TX_JUMP_EVENT = 'tx-jump'
export interface TxJumpDetail { prefix: string; index: number }

export type TranscriptToolEntry = { index: number; tool: TranscriptToolBlock }
export type TranscriptRow =
  | { kind: 'item'; index: number; item: Exclude<TranscriptItemBlock, { kind: 'tool' }> }
  | { kind: 'fold'; start: number; tools: TranscriptToolEntry[] }
  | { kind: 'tool'; entry: TranscriptToolEntry }
  | { kind: 'gap'; ms: number; key: string }

/** Calls that are the session's actual output — never folded. */
export function isInlineTool(t: TranscriptToolBlock): boolean {
  return t.verb === 'edit' || t.verb === 'create' || t.verb === 'agent'
}

export function buildTranscriptRows(items: TranscriptItemBlock[]): TranscriptRow[] {
  const rows: TranscriptRow[] = []
  let lastTs: number | null = null
  items.forEach((item, index) => {
    if (item.ts !== null && lastTs !== null && item.ts - lastTs > GAP_MS) {
      rows.push({ kind: 'gap', ms: item.ts - lastTs, key: `gap-${index}` })
    }
    if (item.ts !== null) lastTs = item.ts
    if (item.kind === 'tool') {
      const entry = { index, tool: item.tool }
      if (isInlineTool(item.tool)) {
        rows.push({ kind: 'tool', entry })
        return
      }
      const prev = rows[rows.length - 1]
      if (prev?.kind === 'fold') prev.tools.push(entry)
      else rows.push({ kind: 'fold', start: index, tools: [entry] })
      return
    }
    rows.push({ kind: 'item', index, item })
  })
  return rows
}

export function fmtGap(ms: number): string {
  const m = Math.round(ms / 60_000)
  if (m < 60) return `${m}m later`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h}h ${r}m later` : `${h}h later`
}

/** "9:57 AM" — the reader already knows the day from the session header. */
export function fmtTime(ts: number | null): string {
  return ts === null ? '' : formatTabTimeBlock(ts)
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** "Read 6 files, ran 3 commands" — Claude Code's folded line. */
export function toolFoldLabel(tools: TranscriptToolBlock[]): string {
  const files = new Set(tools.filter(t => t.verb === 'read').map(t => t.file ?? t.target)).size
  const count = (verb: TranscriptToolBlock['verb']) => tools.filter(t => t.verb === verb).length
  const parts: string[] = []
  if (files) parts.push(`read ${plural(files, 'file')}`)
  if (count('run')) parts.push(`ran ${plural(count('run'), 'command')}`)
  if (count('search')) parts.push(`searched ${plural(count('search'), 'pattern')}`)
  if (count('web')) parts.push(plural(count('web'), 'web lookup'))
  if (count('other')) parts.push(`used ${plural(count('other'), 'tool')}`)
  const s = parts.join(', ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function transcriptItemText(item: TranscriptItemBlock): string {
  switch (item.kind) {
    case 'user':
      return item.segments.map(s => (s.kind === 'text' ? s.text : s.paste.body)).join('\n')
    case 'assistant':
      return item.text
    case 'tool':
      return `${item.tool.name} ${item.tool.target} ${item.tool.result ?? ''}`
    case 'command':
      return `${item.name} ${item.args}`
    case 'peer':
      return `${item.from} ${item.text}`
    default:
      return ''
  }
}
