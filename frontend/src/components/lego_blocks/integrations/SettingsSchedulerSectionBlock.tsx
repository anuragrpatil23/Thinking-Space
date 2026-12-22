import { type Dispatch, type SetStateAction } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_CONTROL_CLASS_BLOCK, SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { type SchedulerSettingsBlock, type ScheduledTaskBlock } from '@/services/orchestrators/schedulerSettingsOrch'
import { type ScheduledTaskActionOptionBlock } from '@/services/lego_blocks/integrations/schedulerSettingsBlock'

/** Settings ▸ the scheduler tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsSchedulerSectionBlock({
  onAddScheduledTime,
  onRemoveScheduledTime,
  onUpdateScheduledTask,
  schedulerActionOptionById,
  schedulerNewTimeByTaskId,
  schedulerNextRunByTaskId,
  schedulerSettingsDraft,
  setSchedulerNewTimeByTaskId,
}: {
  onAddScheduledTime: (taskId: string, time: string) => void
  onRemoveScheduledTime: (taskId: string, time: string) => void
  onUpdateScheduledTask: (taskId: string, patch: Partial<ScheduledTaskBlock>) => void
  schedulerActionOptionById: Map<"vault_sync", ScheduledTaskActionOptionBlock>
  schedulerNewTimeByTaskId: Record<string, string>
  schedulerNextRunByTaskId: { [k: string]: number | null; }
  schedulerSettingsDraft: SchedulerSettingsBlock
  setSchedulerNewTimeByTaskId: Dispatch<SetStateAction<Record<string, string>>>
}) {
  return (
    <>
    <>
      {schedulerSettingsDraft.tasks.map((task) => {
        const taskOption = schedulerActionOptionById.get(task.action)
        const nextRunAt = schedulerNextRunByTaskId[task.id]
        return (
          <SettingsGroupBlock
            key={task.id}
            heading={taskOption?.label ?? task.action} scope="everywhere"
            footnote={task.enabled && nextRunAt
              ? `Next run: ${new Date(nextRunAt).toLocaleString()}`
              : 'Task is disabled. Enable it to schedule runs.'}
          >
            <SettingsRowBlock
              as="label"
              label="Enabled"
              description={taskOption?.description ?? 'Scheduled task'}
              control={(
                <Switch
                  checked={task.enabled}
                  onCheckedChange={(checked) => onUpdateScheduledTask(task.id, { enabled: checked })}
                  aria-label={`Enable ${taskOption?.label ?? task.action}`}
                />
              )}
            />
            <SettingsRowBlock
              label="Scheduled times"
              description={task.timesOfDay.length === 0 ? 'No times set.' : undefined}
              control={(
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {task.timesOfDay.map(time => (
                    <span
                      key={time}
                      className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted/30 px-2 py-0.5 text-label"
                    >
                      <span className="font-mono">{time}</span>
                      {task.timesOfDay.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveScheduledTime(task.id, time)}
                          className="text-muted-foreground/50 transition-colors hover:text-destructive"
                          title="Remove time"
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            />
            <SettingsRowBlock
              label="Add a time"
              control={(
                <>
                  <input
                    type="time"
                    step={60}
                    value={schedulerNewTimeByTaskId[task.id] ?? ''}
                    onChange={(e) => setSchedulerNewTimeByTaskId(prev => ({ ...prev, [task.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        onAddScheduledTime(task.id, schedulerNewTimeByTaskId[task.id] ?? '')
                        setSchedulerNewTimeByTaskId(prev => ({ ...prev, [task.id]: '' }))
                      }
                    }}
                    aria-label={`New time for ${taskOption?.label ?? task.action}`}
                    className={SETTINGS_CONTROL_CLASS_BLOCK}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => {
                      onAddScheduledTime(task.id, schedulerNewTimeByTaskId[task.id] ?? '')
                      setSchedulerNewTimeByTaskId(prev => ({ ...prev, [task.id]: '' }))
                    }}
                    disabled={!schedulerNewTimeByTaskId[task.id]?.trim()}
                  >
                    Add
                  </Button>
                </>
              )}
            />
          </SettingsGroupBlock>
        )
      })}

    </>
    </>
  )
}
