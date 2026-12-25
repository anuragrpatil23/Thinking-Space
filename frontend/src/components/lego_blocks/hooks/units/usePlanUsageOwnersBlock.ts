import { useMemo } from 'react'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import type { PlanUsageMoveBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'
import { baseSessionIdBlock } from '@/services/orchestrators/aiLimitShareOrch'

/** Which project each movement of a weekly limit was for, and whether the person or an agent made it. From every session, not only those a filter leaves. */
export function usePlanUsageOwnersBlock(allSessions: ParsedSession[]) {
  const projectByBaseSid = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of allSessions) {
      if (s.source !== 'claude-code' && s.source !== 'codex') continue
      if (s.project) map.set(baseSessionIdBlock(s), s.project)
    }
    return map
  }, [allSessions])
  // The plan limit is one pool the person and their agents share, so what is
  // said of it always holds both, whatever the actor view. A move is credited to whichever window of its session was running
  // when it was read: the latest one started by then.
  const actorOfMove = useMemo(() => {
    const starts = new Map<string, Array<{ ms: number; agent: boolean }>>()
    for (const s of allSessions) {
      if (s.source !== 'claude-code' && s.source !== 'codex') continue
      const sid = baseSessionIdBlock(s)
      const arr = starts.get(sid) ?? []
      arr.push({ ms: Date.parse(s.startedIso), agent: s.actor === 'agent' })
      starts.set(sid, arr)
    }
    for (const arr of starts.values()) arr.sort((a, b) => a.ms - b.ms)
    return (move: PlanUsageMoveBlock): 'me' | 'agent' => {
      const arr = move.baseSid ? starts.get(move.baseSid) : undefined
      if (!arr || arr.length === 0) return 'me'
      const t = move.t * 1000
      let pick = arr[0]
      for (const w of arr) {
        if (w.ms <= t) pick = w
        else break
      }
      return pick.agent ? 'agent' : 'me'
    }
  }, [allSessions])
  return { projectByBaseSid, actorOfMove }
}
