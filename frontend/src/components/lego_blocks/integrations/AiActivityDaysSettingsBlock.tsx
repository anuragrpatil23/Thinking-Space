import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { SwitchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { filterChipClassBlock } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsOpenRowBlock, SettingsStepperBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { useAiPlanUsageBlock } from '@/components/lego_blocks/hooks/shared/useAiPlanUsageBlock'
import {
  AI_ACTIVITY_POOL_HOURS_MAX,
  AI_ACTIVITY_POOL_HOURS_MIN,
  AI_ACTIVITY_USABLE_HOURS_MAX,
  AI_ACTIVITY_USABLE_HOURS_MIN,
  followClaudeResetDayBlock,
  getAiActivityCalendarMode,
  getAiActivityRestDays,
  getAiActivityRestDaysAuto,
  getAiActivitySetMode,
  getAiActivityThinkingPoolHours,
  getAiActivityUsableHours,
  getAiActivityWorkMixMode,
  setAiActivityCalendarMode,
  setAiActivityRestDays,
  setAiActivityRestDaysAuto,
  setAiActivitySetMode,
  setAiActivityThinkingPoolHours,
  setAiActivityUsableHours,
  setAiActivityWorkMixMode,
} from '@/services/lego_blocks/units/storageKeyBlock'

/** The calendar's three shapes. The store keeps two switches, and the sets win over the dates. */
type CalendarBlock = 'weeks' | 'dates' | 'sets'
const readCalendar = (): CalendarBlock => getAiActivitySetMode() ? 'sets' : getAiActivityCalendarMode() ? 'dates' : 'weeks'

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0]
/** 4 January 2026 was a Sunday. */
const weekdayName = (day: number, style: 'short' | 'long') => new Date(2026, 0, 4 + day).toLocaleDateString(appLocaleBlock(), { weekday: style })

/** Settings ▸ Activity, first: how the days are drawn, and what they are measured against. */
export default function AiActivityDaysSettingsBlock() {
  const [calendar, setCalendar] = useState(readCalendar)
  const [byKind, setByKind] = useState(getAiActivityWorkMixMode)
  const [focus, setFocus] = useState(getAiActivityThinkingPoolHours)
  const [usable, setUsable] = useState(getAiActivityUsableHours)
  return (
    <>
      <SettingsGroupBlock heading="How days are drawn">
        <SettingsRowBlock
          inline
          label="Calendar"
          description={calendar === 'sets' ? 'Sets start on the 1st of each month.' : undefined}
          control={(
            <NativeSelectBlock
              aria-label="Calendar"
              value={calendar}
              onChange={(event) => {
                const next = event.target.value as CalendarBlock
                setAiActivitySetMode(next === 'sets')
                setAiActivityCalendarMode(next === 'dates')
                setCalendar(next)
              }}
            >
              <option value="weeks">Weeks</option>
              <option value="dates">Weeks with dates</option>
              <option value="sets">3-day sets</option>
            </NativeSelectBlock>
          )}
        />
        <ResetDayRowBlock />
      </SettingsGroupBlock>

      <SettingsGroupBlock scope="device">
        <SettingsRowBlock
          label="Colour days by"
          description={byKind ? 'Each project’s kind of work is set in Projects.' : undefined}
          control={(
            <WorkspaceSegmentedBlock
              ariaLabel="Colour days by"
              size="md"
              equalWidths
              value={byKind ? 'kind' : 'time'}
              onChange={(next) => { setAiActivityWorkMixMode(next === 'kind'); setByKind(next === 'kind') }}
              options={[{ value: 'time', label: 'Time' }, { value: 'kind', label: 'Kind of work' }]}
            />
          )}
        />
        <SettingsRowBlock
          inline
          label="A full day of focus"
          description="A day this long fills its square."
          control={<SettingsStepperBlock label="A full day of focus" unit="hours" step={0.25} min={AI_ACTIVITY_POOL_HOURS_MIN} max={AI_ACTIVITY_POOL_HOURS_MAX} value={focus} onChange={(next) => { setAiActivityThinkingPoolHours(next); setFocus(getAiActivityThinkingPoolHours()) }} />}
        />
        <SettingsRowBlock
          inline
          label="Hours you have in a day"
          description="After sleep, meals and breaks."
          control={<SettingsStepperBlock label="Hours you have in a day" unit="hours" step={0.25} min={AI_ACTIVITY_USABLE_HOURS_MIN} max={AI_ACTIVITY_USABLE_HOURS_MAX} value={usable} onChange={(next) => { setAiActivityUsableHours(next); setUsable(getAiActivityUsableHours()) }} />}
        />
      </SettingsGroupBlock>
    </>
  )
}

/** The weekday Claude's limit starts over, marked on this month's days: read from Claude Code, or picked. */
function ResetDayRowBlock() {
  const planUsage = useAiPlanUsageBlock()
  const [open, setOpen] = useState(false)
  const [auto, setAuto] = useState(getAiActivityRestDaysAuto)
  const [days, setDays] = useState(getAiActivityRestDays)
  const resetsAt = planUsage.providers.find(provider => provider.id === 'claude')?.weekly?.resetsAt ?? null
  const named = WEEKDAYS.filter(day => days.includes(day)).map(day => weekdayName(day, days.length > 1 ? 'short' : 'long')).join(', ')
  return (
    <>
      <SettingsOpenRowBlock
        label="Mark the day Claude’s limit resets"
        find="Mark the day Claude’s limit resets"
        description={auto ? 'Read from Claude Code' : undefined}
        value={named || 'Not marked'}
        onOpen={() => setOpen(true)}
      />
      {open && (
        <DialogBlock title="The day Claude’s limit resets" onClose={() => setOpen(false)} footer={<Button type="button" size="sm" onClick={() => setOpen(false)}>Done</Button>}>
          {(resetsAt !== null || auto) && (
            <SwitchFieldBlock
              label="Read it from Claude Code"
              description={resetsAt === null ? 'Claude Code has not said yet.' : `It says ${weekdayName(new Date(resetsAt * 1000).getDay(), 'long')}.`}
              checked={auto}
              onChange={(next) => {
                setAiActivityRestDaysAuto(next)
                setAuto(next)
                followClaudeResetDayBlock(resetsAt)
                setDays(getAiActivityRestDays())
              }}
            />
          )}
          {!auto && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Days to mark">
              {WEEKDAYS.map((day) => {
                const on = days.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={on}
                    aria-label={weekdayName(day, 'long')}
                    className={cn(filterChipClassBlock(on))}
                    onClick={() => { setAiActivityRestDays(on ? days.filter(value => value !== day) : [...days, day]); setDays(getAiActivityRestDays()) }}
                  >
                    {weekdayName(day, 'short')}
                  </button>
                )
              })}
            </div>
          )}
        </DialogBlock>
      )}
    </>
  )
}
