import { useMemo } from 'react'
import { Droplets, Plus, Sprout, Undo2 } from 'lucide-react'
import {
  Button, DataStateBlock, EmptyStateBlock, ListGroupBlock, ListRowBlock, SummaryPanelBlock, TabPageBlock, WorkspacePanelBlock,
  formatTabCountBlock, formatTabDayFromNowBlock, formatTabDayInSentenceBlock, tabDaysBetweenBlock, toTabDayBlock, useTabTaskBlock,
} from '@/kit/UIKit'
import { useTabLogBlock, type TabUnreadableFileBlock, type UseTabThingsBlock } from '@/kit/DataKit'
import PlantMarkBlock from './PlantMarkBlock'
import { nextWaterDay, wateringOf, type Plant, type plants } from './plantsBlock'

// The Today view: one question answered across every plant. Which need water,
// which are fine. Watering one is a single press on its row, and taking it back is another.

export default function TodayPageBlock({ garden, lastWatered, unreadable, isReading, onOpenPlant, onAdd, onWater, onWatered }: {
  garden: UseTabThingsBlock<typeof plants.fields>
  /** Each plant's last watering day, by plant id; none for one whose log could not be read. */
  lastWatered: Record<string, string | null>
  /** Those logs. */
  unreadable: TabUnreadableFileBlock[]
  /** The watering days are not known yet, so nothing may be called thirsty. */
  isReading: boolean
  onOpenPlant: (id: string) => void
  onAdd: () => void
  onWater: (plant: Plant) => Promise<void>
  onWatered: () => void
}) {
  const today = toTabDayBlock()
  const nextOf = (plant: Plant) => nextWaterDay(plant, lastWatered[plant.id] ?? null)
  const byNext = garden.things.filter(plant => plant.id in lastWatered).sort((a, b) => nextOf(a).localeCompare(nextOf(b)) || a.title.localeCompare(b.title))
  const done = byNext.filter(plant => lastWatered[plant.id] === today)
  const due = byNext.filter(plant => !done.includes(plant) && nextOf(plant) <= today)
  const later = byNext.filter(plant => !done.includes(plant) && nextOf(plant) > today)

  return (
    <TabPageBlock
      title="Today"
      description="What needs water, and what can wait."
      meta={garden.things.length > 0 ? formatTabCountBlock(garden.things.length, 'plant') : undefined}
      actions={[{ key: 'add', label: 'Add plant', icon: Plus, primary: garden.things.length === 0, onClick: onAdd }]}
      aside={garden.things.length > 0 && !isReading ? (
        <SummaryPanelBlock
          label="Needs water"
          value={due.length === 0 ? 'Nothing' : formatTabCountBlock(due.length, 'plant')}
          note={unreadable.length > 0 ? 'Of those that could be read' : due.length === 0 ? 'Everything is watered' : 'Waiting for you today'}
          rows={[
            { label: 'Watered today', value: done.length },
            { label: 'Next after that', value: later[0]?.title ?? null, sub: later[0] ? formatTabDayFromNowBlock(nextOf(later[0])) : undefined },
          ]}
        />
      ) : undefined}
    >
      <DataStateBlock
        status={garden.status === 'ready' && isReading ? 'loading' : garden.status}
        error={garden.error}
        onRetry={garden.reload}
        unreadable={[...garden.unreadable, ...unreadable]}
        isEmpty={garden.things.length === 0}
        empty={<EmptyStateBlock icon={Sprout} title="No plants yet" description="Add one and it will tell you when it is thirsty." action={{ label: 'Add plant', icon: Plus, onClick: onAdd }} />}
      >
        {due.length > 0 ? (
          <ListGroupBlock heading="Needs water">
            {due.map(plant => <DueRow key={plant.id} plant={plant} last={lastWatered[plant.id] ?? null} late={tabDaysBetweenBlock(nextOf(plant), today)} onOpen={() => onOpenPlant(plant.id)} onWater={() => onWater(plant)} />)}
          </ListGroupBlock>
        ) : unreadable.length === 0 && (
          <WorkspacePanelBlock className="p-4"><EmptyStateBlock compact done icon={Droplets} title="Everything is watered" description={later[0] ? `Next is ${later[0].title}, ${formatTabDayInSentenceBlock(nextOf(later[0]))}.` : 'Nothing else is waiting.'} /></WorkspacePanelBlock>
        )}
        {done.length > 0 && (
          <ListGroupBlock heading="Watered today">
            {done.map(plant => <DoneRow key={plant.id} plant={plant} today={today} onOpen={() => onOpenPlant(plant.id)} onWatered={onWatered} />)}
          </ListGroupBlock>
        )}
        {later.length > 0 && (
          <ListGroupBlock heading="Can wait">
            {later.map(plant => (
              <ListRowBlock key={plant.id} leading={<PlantMarkBlock plant={plant} />} title={plant.title} subtitle={plant.room || undefined} meta={formatTabDayFromNowBlock(nextOf(plant))} onClick={() => onOpenPlant(plant.id)} />
            ))}
          </ListGroupBlock>
        )}
      </DataStateBlock>
    </TabPageBlock>
  )
}

function DueRow({ plant, last, late, onOpen, onWater }: { plant: Plant; last: string | null; late: number; onOpen: () => void; onWater: () => Promise<void> }) {
  const task = useTabTaskBlock(onWater)
  const ago = last ? tabDaysBetweenBlock(last, toTabDayBlock()) : 0
  const when = !last ? 'Never watered' : ago === 1 ? 'Watered yesterday' : `Watered ${formatTabCountBlock(ago, 'day')} ago`
  return (
    <ListRowBlock
      leading={<PlantMarkBlock plant={plant} />}
      title={plant.title}
      subtitle={[last && late > 0 ? `${formatTabCountBlock(late, 'day')} late` : null, when, plant.room].filter(Boolean).join(' · ')}
      onClick={onOpen}
      trailing={<Button type="button" variant="outline" busy={task.busy} aria-label={`Water ${plant.title}`} onClick={() => void task.run()}><Droplets className="h-4 w-4" />Water it</Button>}
    />
  )
}

function DoneRow({ plant, today, onOpen, onWatered }: { plant: Plant; today: string; onOpen: () => void; onWatered: () => void }) {
  const log = useTabLogBlock(useMemo(() => wateringOf(plant.id), [plant.id]))
  const row = log.rows.find(entry => entry.day === today)
  const undo = async () => {
    if (!row) return
    await log.remove(row.id)
    onWatered()
  }
  return (
    <ListRowBlock
      leading={<PlantMarkBlock plant={plant} />}
      title={plant.title}
      subtitle={plant.room || undefined}
      onClick={onOpen}
      trailing={<Button type="button" variant="outline" disabled={!row} aria-label={`${plant.title} was not watered`} onClick={() => void undo()}><Undo2 className="h-4 w-4" />Not yet</Button>}
    />
  )
}
