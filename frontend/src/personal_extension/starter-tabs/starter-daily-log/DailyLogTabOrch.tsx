import { useMemo, useState } from 'react'
import { Activity, List } from 'lucide-react'
import {
  Button,
  DialogBlock,
  NumberFieldBlock,
  TabWorkspaceBlock,
  useSessionStateBlock,
  useTabLogBlock,
  useTabSettingsBlock,
  type WorkspaceNavSectionBlock,
} from '@/components/kit'
import EntriesPageBlock from './EntriesPageBlock'
import OverviewPageBlock from './OverviewPageBlock'
import { WEIGHT_SETTINGS_DEFAULTS, usableEntries, weightLog } from './weightLogBlock'

// ─────────────────────────────────────────────────────────────────────────────
// STARTER TAB 2 of 4: a number recorded over time.
//
// The shape to copy when the person says "I want to log my …" or "show me how
// my … is going". A workspace with two views and no list of things:
//
//   Overview   how it is going: the latest figure and the goal beside a chart,
//              with today's entry made right on the page
//   Entries    exactly what was entered, to correct or take out
//
// The data is a log (one CSV file, weightLogBlock.ts) and the goal is a
// setting kept in the vault, so both are the same on every device.
// ─────────────────────────────────────────────────────────────────────────────

type View = 'overview' | 'entries'

export default function DailyLogTabOrch() {
  const log = useTabLogBlock(weightLog)
  const [settings, setSettings] = useTabSettingsBlock('starter-daily-log', WEIGHT_SETTINGS_DEFAULTS)
  const [view, setView] = useSessionStateBlock<View>('starter-daily-log:view', 'overview')
  const [goalOpen, setGoalOpen] = useState(false)
  const entries = useMemo(() => usableEntries(log.rows), [log.rows])

  const sections: WorkspaceNavSectionBlock[] = [{
    id: 'views',
    label: 'Daily log',
    items: [
      { id: 'overview', label: 'Overview', icon: Activity, active: view === 'overview', onSelect: () => setView('overview') },
      { id: 'entries', label: 'Entries', icon: List, trailing: entries.length > 0 ? String(entries.length) : undefined, active: view === 'entries', onSelect: () => setView('entries') },
    ],
  }]

  return (
    <TabWorkspaceBlock tab="starter-daily-log" title="Daily log" sections={sections}>
      {view === 'overview' ? (
        <OverviewPageBlock
          log={log}
          entries={entries}
          goalKg={settings.goalKg}
          range={settings.range}
          onRangeChange={range => setSettings({ range })}
          onSetGoal={() => setGoalOpen(true)}
        />
      ) : (
        <EntriesPageBlock log={log} entries={entries} />
      )}
      {goalOpen && <GoalDialog current={settings.goalKg} onClose={() => setGoalOpen(false)} onSave={(next) => { setSettings({ goalKg: next }); setGoalOpen(false) }} />}
    </TabWorkspaceBlock>
  )
}

// A one-field question that must be answered before going on: a dialog, not a
// side panel. Used once and small, so it stays in this file.
function GoalDialog({ current, onClose, onSave }: { current: number | null; onClose: () => void; onSave: (next: number | null) => void }) {
  const [value, setValue] = useState<number | null>(current)
  return (
    <DialogBlock
      title="Your goal"
      description="Shown beside your latest entry, with how far there is to go."
      onClose={onClose}
      footer={(
        <>
          {current !== null && <Button type="button" size="sm" variant="ghost" onClick={() => onSave(null)}>Remove goal</Button>}
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="button" size="sm" disabled={value === null} onClick={() => onSave(value)}>Save</Button>
        </>
      )}
    >
      <NumberFieldBlock label="Goal weight" value={value} onChange={setValue} unit="kg" min={0} step={0.1} />
    </DialogBlock>
  )
}
