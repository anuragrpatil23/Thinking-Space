import { useMemo, useState } from 'react'
import { ArchiveRestore, Droplets, FileText } from 'lucide-react'
import {
  BannerBlock, ComposerBlock, DateFieldBlock, EmptyStateBlock, LoadingStateBlock, MonthStripBlock, SummaryPanelBlock, TabPageBlock,
  TabSectionBlock, TimelineBlock, WorkspacePanelBlock, formatTabCountBlock, formatTabDayBlock,
  formatTabDayFromNowBlock, toTabDayBlock, APP_ICONS, StateLineBlock,
} from '@/kit/UIKit'
import { useTabJournalBlock, useTabLogBlock } from '@/kit/DataKit'
import { useOpenVaultFileBlock } from '@/kit/DocumentKit'
import { careOf, nextWaterDay, wateringOf, type Plant } from './plantsBlock'

// One plant's own page. Everything in its folder has a home here: its facts
// beside the page, its watering days as a strip of months, its care journal as
// a timeline that is only ever added to.

export default function PlantPageBlock({
  plant,
  loading,
  onWatered,
  onSetAside,
  onBack,
}: {
  plant: Plant | null
  loading: boolean
  onWatered: () => void
  onSetAside: (aside: boolean) => void
  onBack: () => void
}) {
  if (!plant) {
    return (
      <TabPageBlock title={loading ? 'Opening the plant…' : 'This plant is gone'}>
        {loading ? <LoadingStateBlock rows={3} label="Opening the plant" /> : <EmptyStateBlock title="It is no longer here" description="Its folder may have been moved or renamed in your vault." action={{ label: 'Back to Today', icon: APP_ICONS.back, onClick: onBack }} />}
      </TabPageBlock>
    )
  }
  return <PlantPage plant={plant} onWatered={onWatered} onSetAside={onSetAside} />
}

function PlantPage({ plant, onWatered, onSetAside }: { plant: Plant; onWatered: () => void; onSetAside: (aside: boolean) => void }) {
  // The plant's own files. Memoised: the hooks reload when the file they are given changes.
  const watering = useTabLogBlock(useMemo(() => wateringOf(plant.id), [plant.id]))
  const care = useTabJournalBlock(useMemo(() => careOf(plant.id), [plant.id]))
  const openFile = useOpenVaultFileBlock()
  const [entry, setEntry] = useState('')
  const [entryDay, setEntryDay] = useState<string | null>(toTabDayBlock())
  const [saving, setSaving] = useState(false)

  const today = toTabDayBlock()
  const days = watering.rows.map(row => row.day).filter((day): day is string => day !== null).sort()
  const last = days[days.length - 1] ?? null
  const next = nextWaterDay(plant, last)
  const wateredToday = last === today

  const water = async () => {
    // The log is keyed by day, so a second click today changes nothing.
    if (await watering.append({ day: today })) onWatered()
  }
  const addEntry = async () => {
    setSaving(true)
    if (await care.append(entry, entryDay ?? today)) {
      setEntry('')
      setEntryDay(today)
    }
    setSaving(false)
  }

  return (
    <TabPageBlock
      title={plant.title}
      description={plant.room || 'No room yet'}
      meta={last ? `Watered ${formatTabDayFromNowBlock(last).toLowerCase()}` : 'Never watered'}
      actions={[
        { key: 'water', label: wateredToday ? 'Watered today' : 'Water it', icon: Droplets, primary: true, disabled: wateredToday || plant.setAside, onClick: () => void water() },
        { key: 'open', label: 'Open its note', icon: FileText, onClick: () => openFile(plant.path) },
        plant.setAside
          ? { key: 'back', label: 'Bring it back', icon: ArchiveRestore, onClick: () => onSetAside(false) }
          : { key: 'aside', label: 'Set aside', destructive: true, onClick: () => onSetAside(true) },
      ]}
      aside={(
        <SummaryPanelBlock
          label="Next water"
          value={plant.setAside ? 'Set aside' : formatTabDayFromNowBlock(next)}
          note={plant.setAside ? 'Kept with all its history' : formatTabDayBlock(next)}
          rows={[
            { label: 'Every', value: `${plant.every_days ?? 7} days` },
            { label: 'Last watered', value: last ? formatTabDayBlock(last) : 'Never' },
            { label: 'Times watered', value: days.length, divided: true },
            { label: 'Since', value: formatTabDayBlock(plant.created.slice(0, 10)) },
          ]}
        />
      )}
    >
      {plant.setAside && <BannerBlock tone="info" title="This plant is set aside" action={{ label: 'Bring it back', onClick: () => onSetAside(false) }}>Its watering days and journal are kept exactly as they were.</BannerBlock>}

      {/* A gap in the data shows as a gap: months with no watering stay as quiet slots. */}
      <MonthStripBlock
        title="When it was watered"
        note={formatTabCountBlock(days.length, 'time')}
        items={watering.rows.filter((row): row is typeof row & { day: string } => row.day !== null).map(row => ({
          key: row.id,
          day: row.day,
          title: row.note || 'Watered',
          mark: <span className="block h-2.5 w-2.5 rounded-full bg-info-vivid" />,
        }))}
      />

      <TabSectionBlock title="Care journal">
        {/* Entries are only ever added to: a change of mind is a new entry. The day is there for one written late. */}
        <ComposerBlock
          value={entry}
          onChange={setEntry}
          onSend={() => void addEntry()}
          sendLabel="Add entry"
          busy={saving}
          rows={2}
          placeholder="What did you do, or decide? Repotted it, moved it, noticed brown tips…"
          leading={<DateFieldBlock ariaLabel="Day of this entry" value={entryDay} onChange={setEntryDay} max={today} />}
        />
        {care.entries.length === 0 ? (
          <StateLineBlock inline kind="empty">Nothing written yet.</StateLineBlock>
        ) : (
          <WorkspacePanelBlock className="p-4">
            <TimelineBlock items={[...care.entries].reverse().map(item => ({ key: item.id, day: item.day ?? plant.created.slice(0, 10), title: item.text }))} />
          </WorkspacePanelBlock>
        )}
      </TabSectionBlock>
    </TabPageBlock>
  )
}
