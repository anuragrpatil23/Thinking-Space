import { useEffect, useMemo, useRef, useState } from 'react'
import { ArchiveRestore, Camera, Droplets, FileText, Pencil, Plus } from 'lucide-react'
import {
  BannerBlock, Button, ComposerBlock, DataTableBlock, TabPictureBlock, DateFieldBlock, EmptyStateBlock, LoadingStateBlock, MonthStripBlock, SummaryPanelBlock, TabPageBlock,
  TabSectionBlock, TimelineBlock, WorkspacePanelBlock, formatTabCountBlock, formatTabDayBlock,
  formatTabDayFromNowBlock, formatTabDayInSentenceBlock, tabDaysBetweenBlock, toTabDayBlock, APP_ICONS, StateLineBlock, UnreadableFilesBlock,
} from '@/kit/UIKit'
import { TabPhotoDialogBlock, useTabJournalBlock, useTabLogBlock } from '@/kit/DataKit'
import { useOpenVaultFileBlock } from '@/kit/DocumentKit'
import HowOftenChartBlock from './HowOftenChartBlock'
import { TAB, careOf, daysOf, nextWaterDay, photoPathOf, photosFolderOf, wateringOf, type Plant } from './plantsBlock'

// One plant's own page. Everything in its folder has a home here: its photo and
// facts beside the page, its watering days as a strip of months, a chart of the days
// between them and a table where a wrong one is put right, its care journal as a timeline that is only ever added to.

export default function PlantPageBlock({
  plant,
  loading,
  onWatered,
  onSetAside,
  onEdit,
  onPhoto,
  onBack,
}: {
  plant: Plant | null
  loading: boolean
  onWatered: () => void
  onSetAside: (aside: boolean) => void
  onEdit: () => void
  onPhoto: (name: string) => void
  onBack: () => void
}) {
  if (!plant) {
    return (
      <TabPageBlock title={loading ? 'Opening the plant…' : 'This plant is gone'}>
        {loading ? <LoadingStateBlock rows={3} label="Opening the plant" /> : <EmptyStateBlock title="It is no longer here" description="Its folder may have been moved or renamed in your vault." action={{ label: 'Back to Today', icon: APP_ICONS.back, onClick: onBack }} />}
      </TabPageBlock>
    )
  }
  return <PlantPage plant={plant} onWatered={onWatered} onSetAside={onSetAside} onEdit={onEdit} onPhoto={onPhoto} />
}

function PlantPage({ plant, onWatered, onSetAside, onEdit, onPhoto }: { plant: Plant; onWatered: () => void; onSetAside: (aside: boolean) => void; onEdit: () => void; onPhoto: (name: string) => void }) {
  // The plant's own files. Memoised: the hooks reload when the file they are given changes.
  const watering = useTabLogBlock(useMemo(() => wateringOf(plant.id), [plant.id]))
  const care = useTabJournalBlock(useMemo(() => careOf(plant.id), [plant.id]))
  const openFile = useOpenVaultFileBlock()
  const [entry, setEntry] = useState('')
  const [entryDay, setEntryDay] = useState<string | null>(toTabDayBlock())
  const [saving, setSaving] = useState(false)
  const [forgottenDay, setForgottenDay] = useState<string | null>(null)
  const [choosingPhoto, setChoosingPhoto] = useState(false)

  const today = toTabDayBlock()
  // Not read yet, or not to be read: then nothing here may say "never"
  const isKnown = watering.status === 'ready' && watering.unreadable.length === 0
  const photo = photoPathOf(plant)
  const days = daysOf(watering.rows)
  const last = days[days.length - 1] ?? null
  const next = nextWaterDay(plant, last)
  const nextInWords = formatTabDayFromNowBlock(next)
  const wateredToday = last === today

  // The sidebar and Today follow every change made here, an Undo included.
  const known = days.join()
  const told = useRef<string | null>(null)
  const tell = useRef(onWatered)
  tell.current = onWatered
  useEffect(() => {
    if (watering.status !== 'ready') return
    if (told.current !== null && told.current !== known) tell.current()
    told.current = known
  }, [watering.status, known])

  const addForgotten = async () => {
    if (forgottenDay && await watering.append({ day: forgottenDay })) setForgottenDay(null)
  }
  const addEntry = async () => {
    setSaving(true)
    if (await care.append(entry, entryDay ?? today)) {
      // Only what was saved: the next words may have been begun meanwhile.
      setEntry(now => (now === entry ? '' : now))
      setEntryDay(today)
    }
    setSaving(false)
  }

  return (
    <TabPageBlock
      title={plant.title}
      description={plant.room || 'No room yet'}
      meta={!isKnown ? undefined : last ? `Watered ${formatTabDayInSentenceBlock(last)}` : 'Never watered'}
      actions={[
        { key: 'water', label: wateredToday ? 'Watered today' : 'Water it', icon: Droplets, primary: true, disabled: !isKnown || wateredToday || plant.setAside, onClick: () => void watering.append({ day: today }) },
        { key: 'photo', label: plant.photo ? 'Change photo' : 'Add photo', icon: Camera, onClick: () => setChoosingPhoto(true) },
        { key: 'edit', label: 'Change name, room or days', icon: Pencil, onClick: onEdit },
        { key: 'open', label: 'Open its file', icon: FileText, onClick: () => openFile(plant.path) },
        plant.setAside
          ? { key: 'back', label: 'Bring it back', icon: ArchiveRestore, onClick: () => onSetAside(false) }
          : { key: 'aside', label: 'Set aside', destructive: true, onClick: () => onSetAside(true) },
      ]}
      aside={(
        <>
        {photo && <TabPictureBlock tab={TAB} path={photo} title={plant.title} maxHeight={420} />}
        {isKnown && <SummaryPanelBlock
          label="Next water"
          value={plant.setAside ? 'Set aside' : next <= today ? 'Today' : nextInWords}
          note={plant.setAside ? 'Kept with all its history' : !last ? 'Never watered yet' : next < today ? `${formatTabCountBlock(tabDaysBetweenBlock(next, today), 'day')} late` : nextInWords === formatTabDayBlock(next) ? undefined : formatTabDayBlock(next)}
          rows={[
            { label: 'Every', value: formatTabCountBlock(plant.every_days ?? 7, 'day') },
            { label: 'Last watered', value: last ? formatTabDayBlock(last) : 'Never' },
          ]}
        />}
        </>
      )}
    >
      {plant.setAside && <BannerBlock tone="info" title="This plant is set aside" action={{ label: 'Bring it back', onClick: () => onSetAside(false) }}>Its watering days and journal are kept exactly as they were.</BannerBlock>}

      <UnreadableFilesBlock files={[...watering.unreadable, ...care.unreadable]} />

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

      <HowOftenChartBlock days={days} every={plant.every_days ?? 7} />

      <TabSectionBlock title="Care journal">
        {/* Entries are only ever added to: a change of mind is a new entry. The day is there for one written late. */}
        <ComposerBlock
          value={entry}
          onChange={setEntry}
          onSend={() => void addEntry()}
          sendLabel="Add entry"
          busy={saving}
          rows={2}
          placeholder="Repotted it, moved it, noticed brown tips…"
          leading={<DateFieldBlock ariaLabel="Day of this entry" value={entryDay} onChange={setEntryDay} max={today} />}
        />
        {care.status !== 'ready' || care.unreadable.length > 0 ? null : care.entries.length === 0 ? (
          <StateLineBlock inline kind="empty">Nothing written yet.</StateLineBlock>
        ) : (
          <WorkspacePanelBlock className="p-4">
            <TimelineBlock items={[...care.entries].reverse().map(item => ({ key: item.id, day: item.day ?? plant.created.slice(0, 10), title: item.text }))} />
          </WorkspacePanelBlock>
        )}
      </TabSectionBlock>

      <TabSectionBlock
        title="Watering days"
        trailing={(
          <span className="flex items-center gap-2">
            <DateFieldBlock ariaLabel="A day you forgot to mark" value={forgottenDay} onChange={setForgottenDay} max={today} />
            <Button type="button" variant="outline" disabled={!forgottenDay} onClick={() => void addForgotten()}><Plus className="h-4 w-4" />Add day</Button>
          </span>
        )}
      >
        {!isKnown ? null : days.length === 0 ? (
          <StateLineBlock inline kind="empty">Never watered. Add a day you remember, or press “Water it”.</StateLineBlock>
        ) : (
          <DataTableBlock
            rows={watering.rows}
            rowKey={row => row.id}
            initialSort={{ key: 'day', direction: 'desc' }}
            columns={[
              { key: 'day', header: 'Day', cell: row => formatTabDayBlock(row.day), sortValue: row => row.day ?? '' },
              { key: 'after', header: 'Days since the one before', align: 'right', value: row => gapBefore(days, row.day), cell: row => gapBefore(days, row.day) ?? 'First one' },
            ]}
            rowActions={row => [{ key: 'remove', label: 'Remove this day', destructive: true, onClick: () => void watering.remove(row.id) }]}
          />
        )}
      </TabSectionBlock>
      {choosingPhoto && <TabPhotoDialogBlock tab={TAB} folder={photosFolderOf(plant)} hasPhoto={Boolean(plant.photo)} onClose={() => setChoosingPhoto(false)} onPhoto={onPhoto} />}
    </TabPageBlock>
  )
}

/** Days between this watering and the one before it. */
function gapBefore(days: string[], day: string | null): number | null {
  const place = day ? days.indexOf(day) : -1
  return day && place > 0 ? tabDaysBetweenBlock(days[place - 1], day) : null
}
