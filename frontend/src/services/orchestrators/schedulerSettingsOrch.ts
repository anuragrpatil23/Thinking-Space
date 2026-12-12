import {
  getNextScheduledTaskRunAtBlock,
  getPreviousScheduledTaskRunAtBlock,
  SCHEDULED_TASK_ACTION_OPTIONS_BLOCK,
  type SchedulerSettingsBlock,
  type ScheduledTaskActionBlock,
  type ScheduledTaskBlock,
} from '@/services/lego_blocks/integrations/schedulerSettingsBlock'

export type {
  SchedulerSettingsBlock,
  ScheduledTaskActionBlock,
  ScheduledTaskBlock,
}

export { SCHEDULED_TASK_ACTION_OPTIONS_BLOCK }

export function getPreviousScheduledTaskRunAtOrch(task: ScheduledTaskBlock, nowMs = Date.now()): number | null {
  return getPreviousScheduledTaskRunAtBlock(task, nowMs)
}

export function getNextScheduledTaskRunAtOrch(task: ScheduledTaskBlock, nowMs = Date.now()): number | null {
  return getNextScheduledTaskRunAtBlock(task, nowMs)
}
