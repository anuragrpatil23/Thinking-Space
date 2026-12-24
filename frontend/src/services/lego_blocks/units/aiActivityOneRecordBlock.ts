// One session, one record: the same session is known from its transcript, from a copy in the vault and from the prompt log.

import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { sessionIdOf } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'

function findUuidByPrefix(sessions: ParsedSession[], short: string): string | null {
  for (const s of sessions) {
    const id = sessionIdOf(s)
    if (id.length > 8 && id.startsWith(short)) return id
  }
  return null
}

/** Without the copies and the prompt-log rows a real record covers. */
function withoutCovered(raw: ParsedSession[]): ParsedSession[] {
  const coveredFullIds = new Set<string>()
  const coveredShortIds = new Set<string>()
  for (const s of raw) {
    if (s.path.startsWith('history/')) continue
    const base = sessionIdOf(s).split('::', 1)[0]
    if (base.length === 8) coveredShortIds.add(base)
    else coveredFullIds.add(base)
  }
  // A vault copy of a transcript gives way to the transcript, whichever sittings
  // that has: a forked session's own first sitting does not carry the bare id.
  const nativeIds = new Set(raw.filter(s => s.path.startsWith('native/')).map(s => sessionIdOf(s).split('::', 1)[0]))
  const nativeShortIds = new Set([...nativeIds].map(id => id.slice(0, 8)))
  return raw.filter(s => {
    if (!s.path.startsWith('history/')) {
      if (s.path.startsWith('native/') || (s.source !== 'claude-code' && s.source !== 'codex')) return true
      const id = sessionIdOf(s)
      return !(id.length === 8 ? nativeShortIds : nativeIds).has(id)
    }
    const base = sessionIdOf(s).split('::', 1)[0]
    if (coveredFullIds.has(base)) return false
    return !coveredShortIds.has(base.slice(0, 8))
  })
}

/**
 * Dedupe before returning to consumers.
 * For each session id (full UUID for native, 8-char short id for vault),
 * prefer the richer native record when both exist — it has explicit cwd,
 * millisecond timestamps, and the full sessionId.
 * Reconstructed history rows are the lowest-priority source: drop every
 * window of a history session when ANY real (native/vault) record covers the
 * same base sessionId. Mixing windows from a real transcript with leftover
 * history windows would double-count, so coverage is all-or-nothing per id.
 */
export function oneRecordPerSessionBlock(raw: ParsedSession[]): ParsedSession[] {
  const all = withoutCovered(raw)
  const byId = new Map<string, ParsedSession>()
  for (const s of all) {
    const id = sessionIdOf(s)
    // Normalize vault short ids onto the matching native UUID prefix when
    // we have one, so the same session collapses into one entry.
    const normalizedId = id.length === 8
      ? findUuidByPrefix(all, id) ?? id
      : id
    const existing = byId.get(normalizedId)
    if (!existing) {
      byId.set(normalizedId, s)
      continue
    }
    // Prefer native (path starts with "native/"). If both same type, keep the
    // one with the higher userMsgCount (more complete).
    const existingIsNative = existing.path.startsWith('native/')
    const candidateIsNative = s.path.startsWith('native/')
    if (candidateIsNative && !existingIsNative) {
      byId.set(normalizedId, s)
    } else if (candidateIsNative === existingIsNative && s.userMsgCount > existing.userMsgCount) {
      byId.set(normalizedId, s)
    }
  }

  return [...byId.values()].sort(
    (a, b) => Date.parse(a.startedIso) - Date.parse(b.startedIso),
  )
}
