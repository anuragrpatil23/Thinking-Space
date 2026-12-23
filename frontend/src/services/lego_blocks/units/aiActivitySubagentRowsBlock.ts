// A subagent's transcript, counted with the session that started it.
//
// Claude Code writes each subagent to its own file,
// `<project>/<session>/subagents/agent-<id>.jsonl`, whose events carry the
// session's id. (That id says whose it is, not the folder: a fork copies the
// folder too.) Rows are kept one per id, so all but one of a session's
// subagents were dropped, with everything they spent (2026-12-23: 44 dollars of
// 333 on one day), and a subagent with more messages than the session's first
// sitting took that sitting's place.
//
// A subagent is work the session asked for, so it is not a row of its own: what
// it spent is added to the sitting it was started in, and that sitting's actor is
// its actor. Its time is not added: the sitting covers it while the session
// works, and what a subagent does after the session's last event is not counted.

import type { ParsedSession, SessionTokens } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { sumTokens } from '@/services/lego_blocks/units/aiPriceTableBlock'

const SUBAGENT_PATH = /^native\/claude\/.*\/subagents\/(?:.*\/)?([^/#]+)\.jsonl(#w\d+)?$/

const baseIdOf = (s: ParsedSession) => (s.sessionId ?? '').split('::', 1)[0]

type SpendSeries = NonNullable<ParsedSession['spendSeries']>

/** Two spends that each count up from zero, as one. */
function mergeSpend(a: SpendSeries, b: SpendSeries): SpendSeries {
  const steps = (series: SpendSeries) => series.map(([t, usd], i) => [t, usd - (series[i - 1]?.[1] ?? 0)] as const)
  let sum = 0
  return [...steps(a), ...steps(b)].sort((x, y) => x[0] - y[0]).map(([t, usd]) => [t, Math.round((sum += usd) * 1e6) / 1e6])
}

function addSpend(row: ParsedSession, sub: ParsedSession): ParsedSession {
  if (!sub.tokens) return row
  const byModel: Record<string, SessionTokens> = { ...row.tokensByModel }
  for (const [model, tokens] of Object.entries(sub.tokensByModel ?? {})) {
    byModel[model] = byModel[model] ? sumTokens([byModel[model], tokens]) : tokens
  }
  return {
    ...row,
    tokens: sumTokens([row.tokens, sub.tokens]),
    tokensByModel: byModel,
    spendSeries: mergeSpend(row.spendSeries ?? [], sub.spendSeries ?? []),
  }
}

/**
 * The rows with every subagent's spend on its session, and no subagent rows. When
 * the session's own transcript is gone, the subagent with the most messages stays
 * as the row for it (the one that always did) and carries the others' spend.
 * Returns new rows where something was added; the given ones are the parse cache's.
 */
export function foldSubagentRowsBlock(rows: readonly ParsedSession[]): ParsedSession[] {
  const own: ParsedSession[] = []
  // Session id → subagent file and sitting → row. A copied folder holds the
  // same subagent twice; it is counted once.
  const subs = new Map<string, Map<string, ParsedSession>>()
  for (const row of rows) {
    const at = SUBAGENT_PATH.exec(row.path)
    if (!at) { own.push(row); continue }
    const parentId = baseIdOf(row)
    const key = at[1] + (at[2] ?? '')
    const list = subs.get(parentId) ?? new Map<string, ParsedSession>()
    const known = list.get(key)
    if (!known || row.userMsgCount > known.userMsgCount) list.set(key, row)
    subs.set(parentId, list)
  }
  if (subs.size === 0) return own

  const sittings = new Map<string, number[]>()
  own.forEach((row, i) => {
    if (!row.path.startsWith('native/claude/')) return
    const id = baseIdOf(row)
    if (subs.has(id)) sittings.set(id, [...(sittings.get(id) ?? []), i])
  })
  for (const [parentId, list] of subs) {
    const found = [...list.values()]
    let at = sittings.get(parentId)
    if (!at) {
      const kept = found.reduce((a, b) => (b.userMsgCount > a.userMsgCount ? b : a))
      found.splice(found.indexOf(kept), 1)
      at = [own.push(kept) - 1]
    }
    for (const sub of found) {
      const start = Date.parse(sub.startedIso)
      const byStart = [...at].sort((a, b) => Date.parse(own[a].startedIso) - Date.parse(own[b].startedIso))
      const target = own[byStart.filter(i => Date.parse(own[i].startedIso) <= start).pop() ?? byStart[0]]
      // The same sitting can be there twice too (the copied folder); one of them is kept later.
      for (const i of at) if (own[i].sessionId === target.sessionId) own[i] = addSpend(own[i], sub)
    }
  }
  return own
}
