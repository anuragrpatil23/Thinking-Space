import { useCallback, useEffect, useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import {
  listSchedulesWithStatusOrch,
  listExternalLaunchdAgentsOrch,
  type ScheduleWithStatusBlock,
  type ExternalLaunchdAgentBlock,
} from '@/services/orchestrators/schedulesOrch'

/** The schedules and how each stands, kept fresh while the page is on screen. */
export function useScheduleListBlock(): {
  schedules: ScheduleWithStatusBlock[]
  /** launchd agents on this Mac that other programs put there. */
  externalAgents: ExternalLaunchdAgentBlock[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
} {
  const [schedules, setSchedules] = useState<ScheduleWithStatusBlock[]>([])
  const [externalAgents, setExternalAgents] = useState<ExternalLaunchdAgentBlock[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [next, agents] = await Promise.all([
        listSchedulesWithStatusOrch(),
        listExternalLaunchdAgentsOrch(),
      ])
      setSchedules(next)
      setExternalAgents(agents.filter(agent => agent.managed === 'external'))
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load schedules')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])
  useVisibleIntervalBlock(refresh, 15000)

  return { schedules, externalAgents, loading, error, refresh }
}
