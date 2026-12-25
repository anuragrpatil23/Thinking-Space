import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { type WindowContextBlock } from '@/services/lego_blocks/units/windowContextBlock'
import { getNextScheduledTaskRunAtOrch, getPreviousScheduledTaskRunAtOrch, SchedulerSettingsBlock, ScheduledTaskBlock } from '@/services/orchestrators/schedulerSettingsOrch'
import { readScheduledTaskLastAttemptByIdBlock, readSchedulerSettingsBlock, writeScheduledTaskLastAttemptAtBlock, writeSchedulerSettingsBlock } from '@/services/lego_blocks/integrations/schedulerSettingsBlock'
import { STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'
import { setSchedulerTasksPreferenceOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'

/**
 * The shell's scheduled tasks, moved out of App.tsx unchanged (2026-12-18): saving the settings
 * (also to the vault, for other devices), running a due task, and the one timer set for the next
 * one (no periodic timer: docs/contracts/ENERGY.md).
 */
export function useSchedulerBlock({
  lastSyncAttemptAt,
  lastSyncedAt,
  needsVaultSetup,
  runSyncAction,
  schedulerSettings,
  setSchedulerSettings,
  syncActionRunning,
  windowContext,
}: {
  lastSyncAttemptAt: number | null
  lastSyncedAt: number
  needsVaultSetup: boolean
  runSyncAction: (mode: "sync" | "rebuild", options?: { source?: "topbar" | "background"; }) => Promise<void>
  schedulerSettings: SchedulerSettingsBlock
  setSchedulerSettings: Dispatch<SetStateAction<SchedulerSettingsBlock>>
  syncActionRunning: "sync" | "rebuild" | null
  windowContext: WindowContextBlock
}) {
  const schedulerTimeoutRef = useRef<number | null>(null)
  const handleSchedulerSettingsChange = useCallback((nextSettings: SchedulerSettingsBlock) => {
    const saved = writeSchedulerSettingsBlock(nextSettings)
    setSchedulerSettings(saved)
    // Persist to vault for cross-device sync
    void setSchedulerTasksPreferenceOrch(saved.tasks)
  }, [setSchedulerSettings])
  // Turned off in another window, it is off here too: the timer is only in one of them, and need not be in that one.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === STORAGE_KEYS.schedulerSettings) setSchedulerSettings(readSchedulerSettingsBlock())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [setSchedulerSettings])
  const runScheduledTask = useCallback((task: ScheduledTaskBlock) => {
    writeScheduledTaskLastAttemptAtBlock(task.id, Date.now())
    if (task.action === 'vault_sync') {
      void runSyncAction('sync', { source: 'background' })
    }
  }, [runSyncAction])

  useEffect(() => {
    return () => {
      if (schedulerTimeoutRef.current !== null) {
        window.clearTimeout(schedulerTimeoutRef.current)
        schedulerTimeoutRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (schedulerTimeoutRef.current !== null) {
      window.clearTimeout(schedulerTimeoutRef.current)
      schedulerTimeoutRef.current = null
    }

    if (needsVaultSetup || syncActionRunning || !windowContext.isBackgroundAuthority) return

    const enabledTasks = schedulerSettings.tasks.filter(task => task.enabled)
    if (enabledTasks.length === 0) return

    const nowMs = Date.now()
    const lastAttemptById = readScheduledTaskLastAttemptByIdBlock()
    let overdueTask: ScheduledTaskBlock | null = null
    let overdueRunAt = Number.POSITIVE_INFINITY
    let nextTask: ScheduledTaskBlock | null = null
    let nextRunAt = Number.POSITIVE_INFINITY

    for (const task of enabledTasks) {
      const previousRunAt = getPreviousScheduledTaskRunAtOrch(task, nowMs)
      const latestRecordedAttemptAt = task.action === 'vault_sync'
        ? Math.max(
            lastAttemptById[task.id] ?? 0,
            lastSyncAttemptAt ?? 0,
            lastSyncedAt ? lastSyncedAt * 1000 : 0,
          )
        : (lastAttemptById[task.id] ?? 0)

      if (previousRunAt && latestRecordedAttemptAt < previousRunAt && previousRunAt < overdueRunAt) {
        overdueRunAt = previousRunAt
        overdueTask = task
      }

      const candidateNextRunAt = getNextScheduledTaskRunAtOrch(task, nowMs)
      if (candidateNextRunAt && candidateNextRunAt < nextRunAt) {
        nextRunAt = candidateNextRunAt
        nextTask = task
      }
    }

    if (overdueTask) {
      runScheduledTask(overdueTask)
      return
    }

    if (!nextTask || !Number.isFinite(nextRunAt)) return

    schedulerTimeoutRef.current = window.setTimeout(() => {
      schedulerTimeoutRef.current = null
      runScheduledTask(nextTask)
    }, Math.max(1000, nextRunAt - nowMs))

    return () => {
      if (schedulerTimeoutRef.current !== null) {
        window.clearTimeout(schedulerTimeoutRef.current)
        schedulerTimeoutRef.current = null
      }
    }
  }, [lastSyncAttemptAt, lastSyncedAt, needsVaultSetup, runScheduledTask, schedulerSettings, syncActionRunning, windowContext.isBackgroundAuthority])

  return { handleSchedulerSettingsChange }
}
