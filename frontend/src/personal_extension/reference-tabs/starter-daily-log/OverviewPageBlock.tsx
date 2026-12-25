import { useState } from 'react'
import { Plus, Target } from 'lucide-react'
import {
  ChartBlock, DataStateBlock, DateFieldBlock, EmptyStateBlock, FieldRowBlock, FormActionsBlock, FormBlock,
  NumberFieldBlock, ProgressBarBlock, SummaryPanelBlock, TabPageBlock, TabSectionBlock, TextFieldBlock,
  WorkspacePanelBlock, WorkspaceSegmentedBlock, formatTabDayBlock, formatTabDayInSentenceBlock, formatTabNumberBlock,
  shiftTabDayBlock, showTabNoticeBlock, toTabDayBlock,
} from '@/kit/UIKit'
import type { UseTabLogBlock } from '@/kit/DataKit'
import type { WeightEntry, weightLog } from './weightLogBlock'

// The Overview: how it is going. The answer is beside the picture (latest,
// change, goal), and the everyday action, today's entry, is on the page
// itself, so the hundredth entry is as quick as the first.

type Range = '30' | '90' | 'all'
const RANGES: Array<{ value: Range; label: string }> = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: 'all', label: 'All' },
]
const kg = (value: number) => `${formatTabNumberBlock(value, 1, 1)} kg`

const daysAgo = (count: number) => shiftTabDayBlock(toTabDayBlock(), -count)

export default function OverviewPageBlock({
  log,
  entries,
  goalKg,
  range,
  onRangeChange,
  onSetGoal,
}: {
  log: UseTabLogBlock<typeof weightLog.columns>
  /** Entries with a day and a number, oldest first. */
  entries: Array<WeightEntry & { day: string; kg: number }>
  goalKg: number | null
  range: Range
  onRangeChange: (next: Range) => void
  onSetGoal: () => void
}) {
  const [day, setDay] = useState<string | null>(toTabDayBlock())
  const [weight, setWeight] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const inRange = range === 'all' ? entries : entries.filter(entry => entry.day >= daysAgo(Number(range)))
  const latest = entries[entries.length - 1] ?? null
  const first = inRange[0] ?? null
  const change = latest && first && latest !== first ? latest.kg - first.kg : null
  const start = entries[0]?.kg ?? null
  // Progress toward the goal, measured from where the log began.
  const progress = goalKg !== null && latest && start !== null && start !== goalKg ? (start - latest.kg) / (start - goalKg) : null
  // Down is the good direction only when the goal is below where the range began.
  const changeIsGood = change === null || goalKg === null || !first ? null : (change < 0) === (goalKg < first.kg)

  const addEntry = async () => {
    // A second press while the first is on its way would be a second entry.
    if (weight === null || !day || saving) return
    setSaving(true)
    const added = await log.append({ day, kg: weight, note: note.trim() })
    setSaving(false)
    if (added) {
      showTabNoticeBlock({ text: `Added ${kg(weight)}`, tone: 'good', action: { label: 'Undo', onClick: () => log.remove(added.id) } })
      // Only what was saved: the next may have been begun meanwhile.
      setWeight(now => (now === weight ? null : now))
      setNote(now => (now === note ? '' : now))
      setDay(toTabDayBlock())
    }
  }

  return (
    <TabPageBlock
      title="Overview"
      description="One number a day, and how it is going."
      meta={latest ? `Last entry ${formatTabDayInSentenceBlock(latest.day)}` : undefined}
      actions={[{ key: 'goal', label: goalKg === null ? 'Set a goal' : 'Change goal', icon: Target, onClick: onSetGoal }]}
      aside={entries.length > 0 ? (
        <>
          <SummaryPanelBlock
            label="Latest"
            value={latest ? kg(latest.kg) : '—'}
            note={latest ? formatTabDayBlock(latest.day) : undefined}
            rows={[
              {
                label: range === 'all' ? 'Change overall' : `Change in ${range} days`,
                value: change === null ? null : `${change > 0 ? '+' : ''}${formatTabNumberBlock(change, 1, 1)} kg`,
                sub: first ? `from ${kg(first.kg)}` : undefined,
                tone: changeIsGood === null || change === 0 ? null : changeIsGood ? 'up' : 'down',
              },
              { label: 'Entries', value: formatTabNumberBlock(entries.length), sub: `since ${formatTabDayBlock(entries[0].day)}`, divided: true },
            ]}
          />
          <SummaryPanelBlock
            label="Goal"
            value={goalKg === null ? 'Not set' : kg(goalKg)}
            note={goalKg !== null && latest ? `${kg(Math.abs(latest.kg - goalKg))} to go` : 'Set one to see how far there is to go'}
          >
            {progress !== null && (
              <div className="pb-2 pt-3">
                <ProgressBarBlock value={progress} detail={`${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`} label="From where you began" tone={progress >= 1 ? 'good' : 'plain'} />
              </div>
            )}
          </SummaryPanelBlock>
        </>
      ) : undefined}
    >
      <TabSectionBlock title="Today">
        <WorkspacePanelBlock className="p-4">
          <FormBlock onSubmit={() => void addEntry()}>
            <FieldRowBlock>
              <NumberFieldBlock label="Weight" value={weight} onChange={setWeight} unit="kg" min={0} step={0.1} placeholder="70.5" />
              <DateFieldBlock label="Day" value={day} onChange={setDay} max={toTabDayBlock()} />
            </FieldRowBlock>
            <TextFieldBlock label="Note" value={note} onChange={setNote} placeholder="Optional" />
            <FormActionsBlock submitLabel="Add entry" busy={saving} disabled={weight === null || !day} />
          </FormBlock>
        </WorkspacePanelBlock>
      </TabSectionBlock>

      <DataStateBlock
        status={log.status}
        error={log.error}
        onRetry={log.reload}
        unreadable={log.unreadable}
        isEmpty={entries.length === 0}
        empty={<EmptyStateBlock icon={Plus} title="No entries yet" description="Add today's number above. The chart appears once there are two." />}
      >
        <TabSectionBlock
          title="Over time"
          // A choice between three things always in view is a segmented control, not a dropdown.
          trailing={<WorkspaceSegmentedBlock ariaLabel="Range" value={range} onChange={onRangeChange} options={RANGES} />}
        >
          <ChartBlock
            kind="line"
            data={inRange.map(entry => ({ day: entry.day, kg: entry.kg }))}
            xKey="day"
            series={[{ key: 'kg', label: 'Weight' }]}
            formatX={value => formatTabDayBlock(String(value))}
            formatValue={value => formatTabNumberBlock(value, 1)}
            height={260}
          />
        </TabSectionBlock>
      </DataStateBlock>
    </TabPageBlock>
  )
}
