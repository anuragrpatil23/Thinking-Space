import { X } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { useSchedulerSettingsBlock } from '@/components/lego_blocks/hooks/shared/useSchedulerSettingsBlock'
import type { SchedulerSettingsBlock } from '@/services/orchestrators/schedulerSettingsOrch'

/** Settings ▸ Advanced: reading the whole folder again at set times. Off as a rule: the app reads it at launch and as files change. */
export default function SettingsSchedulerSectionBlock({ schedulerSettings, onSchedulerSettingsChange }: {
  schedulerSettings: SchedulerSettingsBlock
  onSchedulerSettingsChange: (nextSettings: SchedulerSettingsBlock) => Promise<void> | void
}) {
  const schedule = useSchedulerSettingsBlock({ schedulerSettings, onSchedulerSettingsChange })
  return (
    <SettingsGroupBlock heading="Every day">
      {schedule.schedulerSettingsDraft.tasks.map((task) => {
        const nextRunAt = schedule.schedulerNextRunByTaskId[task.id]
        const typed = schedule.schedulerNewTimeByTaskId[task.id] ?? ''
        const addTyped = () => {
          schedule.onAddScheduledTime(task.id, typed)
          schedule.setSchedulerNewTimeByTaskId(prev => ({ ...prev, [task.id]: '' }))
        }
        return (
          <div key={task.id} className="divide-y divide-border/60">
            <SettingsRowBlock
              as="label"
              label="Read the folder again at set times"
              description={task.enabled && nextRunAt ? `Next: ${new Date(nextRunAt).toLocaleString()}` : 'Rarely needed: it is read when the app opens and as files change.'}
              control={<Switch checked={task.enabled} onCheckedChange={(checked) => schedule.onUpdateScheduledTask(task.id, { enabled: checked })} aria-label="Read the folder again at set times" />}
            />
            {task.enabled && (
              <SettingsRowBlock
                label="Times"
                control={(
                  <span className="flex flex-wrap items-center justify-end gap-1.5">
                    {task.timesOfDay.map(time => (
                      <span key={time} className="inline-flex h-7 items-center gap-1 rounded-control bg-muted px-2 text-body tabular-nums">
                        {time}
                        {task.timesOfDay.length > 1 && (
                          <button type="button" onClick={() => schedule.onRemoveScheduledTime(task.id, time)} aria-label={`Remove ${time}`} className="text-muted-foreground hover:text-destructive">
                            <X className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        )}
                      </span>
                    ))}
                    <InputBlock type="time" step={60} value={typed} onChange={(e) => { const next = e.target.value; schedule.setSchedulerNewTimeByTaskId(prev => ({ ...prev, [task.id]: next })) }} onKeyDown={(e) => { if (e.key === 'Enter') addTyped() }} aria-label="Another time" />
                    <Button type="button" variant="outline" size="sm" onClick={addTyped} disabled={!typed.trim()}>Add</Button>
                  </span>
                )}
              />
            )}
          </div>
        )
      })}
    </SettingsGroupBlock>
  )
}
