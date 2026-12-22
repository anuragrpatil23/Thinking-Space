import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { useSettingsAutoSaveBlock } from '@/components/lego_blocks/hooks/shared/useSettingsAutoSaveBlock'
import { getNextScheduledTaskRunAtOrch, SCHEDULED_TASK_ACTION_OPTIONS_BLOCK, SchedulerSettingsBlock, ScheduledTaskBlock } from '@/services/orchestrators/schedulerSettingsOrch'
import { type SettingsTabId } from '@/components/orchestrators/SettingsOrch'

function sanitizeTimeInputBlock(value: string): string | null {
  const trimmed = value.trim()
  if (!/^\d{2}:\d{2}$/.test(trimmed)) return null
  const [h, m] = trimmed.split(':').map(Number)
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`
}

/** Settings ▸ Scheduler: the schedule being edited, the next run of each task, and saving. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export function useSchedulerSettingsBlock({
  onSchedulerSettingsChange,
  schedulerSettings,
  setBusyAction,
  setError,
  setMessage,
}: {
  onSchedulerSettingsChange: (nextSettings: SchedulerSettingsBlock) => Promise<void> | void
  schedulerSettings: SchedulerSettingsBlock
  setBusyAction: Dispatch<SetStateAction<SettingsTabId | null>>
  setError: Dispatch<SetStateAction<string | null>>
  setMessage: Dispatch<SetStateAction<string | null>>
}) {
  const [schedulerSettingsDraft, setSchedulerSettingsDraft] = useState<SchedulerSettingsBlock>(() => schedulerSettings)
  const [schedulerDirty, setSchedulerDirty] = useState(false)
  const [schedulerNewTimeByTaskId, setSchedulerNewTimeByTaskId] = useState<Record<string, string>>({})
  const schedulerActionOptionById = useMemo(
    () => new Map(SCHEDULED_TASK_ACTION_OPTIONS_BLOCK.map((option) => [option.id, option])),
    [],
  )
  const schedulerNextRunByTaskId = useMemo(() => Object.fromEntries(
    schedulerSettingsDraft.tasks.map((task) => [task.id, getNextScheduledTaskRunAtOrch(task)]),
  ), [schedulerSettingsDraft])
  useEffect(() => {
    setSchedulerSettingsDraft(schedulerSettings)
    setSchedulerDirty(false)
  }, [schedulerSettings])
  const onUpdateScheduledTask = (taskId: string, patch: Partial<ScheduledTaskBlock>) => {
    setSchedulerSettingsDraft((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) => (
        task.id === taskId ? { ...task, ...patch } : task
      )),
    }))
    setSchedulerDirty(true)
    setMessage(null)
    setError(null)
  }

  const onAddScheduledTime = (taskId: string, time: string) => {
    const sanitized = sanitizeTimeInputBlock(time)
    if (!sanitized) return
    setSchedulerSettingsDraft(prev => ({
      ...prev,
      tasks: prev.tasks.map(t => {
        if (t.id !== taskId) return t
        if (t.timesOfDay.includes(sanitized)) return t
        return { ...t, timesOfDay: [...t.timesOfDay, sanitized].sort() }
      }),
    }))
    setSchedulerDirty(true)
    setMessage(null)
    setError(null)
  }

  const onRemoveScheduledTime = (taskId: string, time: string) => {
    setSchedulerSettingsDraft(prev => ({
      ...prev,
      tasks: prev.tasks.map(t => {
        if (t.id !== taskId) return t
        const next = t.timesOfDay.filter(tod => tod !== time)
        return { ...t, timesOfDay: next.length > 0 ? next : t.timesOfDay }
      }),
    }))
    setSchedulerDirty(true)
    setMessage(null)
    setError(null)
  }

  const onResetSchedulerSettings = () => {
    setSchedulerSettingsDraft(schedulerSettings)
    setSchedulerDirty(false)
    setMessage('Scheduler settings reset to saved values.')
    setError(null)
  }

  const onSaveSchedulerSettings = async () => {
    setBusyAction('scheduler')
    setError(null)
    setMessage(null)
    try {
      await onSchedulerSettingsChange(schedulerSettingsDraft)
      setSchedulerDirty(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save scheduler settings')
    } finally {
      setBusyAction(null)
    }
  }

  useSettingsAutoSaveBlock({
    draft: schedulerSettingsDraft,
    dirty: schedulerDirty,
    save: onSaveSchedulerSettings,
    restore: (settings) => { setSchedulerSettingsDraft(settings); setSchedulerDirty(true) },
    saved: schedulerSettings,
    what: 'Sync times',
    delayMs: 300,
  })

  return { schedulerSettingsDraft, schedulerDirty, schedulerNewTimeByTaskId, setSchedulerNewTimeByTaskId, schedulerActionOptionById, schedulerNextRunByTaskId, onUpdateScheduledTask, onAddScheduledTime, onRemoveScheduledTime, onResetSchedulerSettings, onSaveSchedulerSettings }
}
