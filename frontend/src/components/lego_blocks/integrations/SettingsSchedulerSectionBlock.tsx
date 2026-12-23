import { Button } from '@/components/lego_blocks/units/ui/button'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { useSchedulerSettingsBlock } from '@/components/lego_blocks/hooks/shared/useSchedulerSettingsBlock'
import type { SchedulerSettingsBlock } from '@/services/orchestrators/schedulerSettingsOrch'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'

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
                      task.timesOfDay.length > 1
                        ? <ChipBlock key={time} removeLabel={`Remove ${time}`} onRemove={() => schedule.onRemoveScheduledTime(task.id, time)}>{time}</ChipBlock>
                        : <span key={time} className="text-body tabular-nums">{time}</span>
                    ))}
                    <InputBlock type="time" step={60} value={typed} onChange={(e) => { const next = e.target.value; schedule.setSchedulerNewTimeByTaskId(prev => ({ ...prev, [task.id]: next })) }} onKeyDown={(e) => { if (e.key === 'Enter') addTyped() }} aria-label="Another time" />
                    <Button type="button" variant="outline" onClick={addTyped} disabled={!typed.trim()}>Add</Button>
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
