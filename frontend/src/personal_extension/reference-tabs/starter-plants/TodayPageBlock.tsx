import { Droplets, Plus, Sprout } from 'lucide-react'
import {
  DataStateBlock, DataTableBlock, EmptyStateBlock, InitialMarkBlock, SummaryPanelBlock, TabPageBlock,
  TableCellBlock, formatTabCountBlock, formatTabDayBlock, formatTabDayFromNowBlock, showTabErrorNoticeBlock,
  showTabNoticeBlock, toTabDayBlock,
} from '@/kit/UIKit'
import { appendTabLogRowOrch, type UseTabThingsBlock } from '@/kit/DataKit'
import { nextWaterDay, wateringOf, type Plant, type plants } from './plantsBlock'

// The Today view: one question answered across every plant. Which need water,
// which are fine. Watering one is a single click on its row.

export default function TodayPageBlock({
  garden,
  lastWatered,
  onOpenPlant,
  onAdd,
  onWatered,
}: {
  garden: UseTabThingsBlock<typeof plants.fields>
  /** Each plant's last watering day, by plant id. */
  lastWatered: Record<string, string | null>
  onOpenPlant: (id: string) => void
  onAdd: () => void
  onWatered: () => void
}) {
  const today = toTabDayBlock()
  const nextOf = (plant: Plant) => nextWaterDay(plant, lastWatered[plant.id] ?? null)
  const dueNow = garden.things.filter(plant => nextOf(plant) <= today)
  const soonest = [...garden.things].filter(plant => nextOf(plant) > today).sort((a, b) => nextOf(a).localeCompare(nextOf(b)))[0] ?? null

  const water = async (plant: Plant) => {
    try {
      await appendTabLogRowOrch(wateringOf(plant.id), { day: today })
      showTabNoticeBlock({ text: `Watered ${plant.title}`, tone: 'good' })
      onWatered()
    } catch (error) {
      showTabErrorNoticeBlock('Could not save', error)
    }
  }

  return (
    <TabPageBlock
      title="Today"
      description="What needs water, and what is fine."
      meta={garden.things.length > 0 ? formatTabCountBlock(garden.things.length, 'plant') : undefined}
      actions={[{ key: 'add', label: 'Add plant', icon: Plus, primary: garden.things.length === 0, onClick: onAdd }]}
      aside={garden.things.length > 0 ? (
        <SummaryPanelBlock
          label="Due"
          value={dueNow.length === 0 ? 'Nothing' : formatTabCountBlock(dueNow.length, 'plant')}
          note={dueNow.length === 0 ? 'Everything is watered' : 'Waiting for water today'}
          rows={[
            { label: 'Next after that', value: soonest ? soonest.title : null, sub: soonest ? formatTabDayFromNowBlock(nextOf(soonest)) : undefined },
            { label: 'Set aside', value: garden.aside.length > 0 ? garden.aside.length : null, divided: true },
          ]}
        />
      ) : undefined}
    >
      <DataStateBlock
        status={garden.status}
        error={garden.error}
        onRetry={garden.reload}
        unreadable={garden.unreadable}
        isEmpty={garden.things.length === 0}
        empty={<EmptyStateBlock icon={Sprout} title="No plants yet" description="Add one and it will tell you when it is thirsty." action={{ label: 'Add plant', icon: Plus, onClick: onAdd }} />}
      >
        <DataTableBlock
          rows={garden.things}
          rowKey={plant => plant.id}
          onRowClick={plant => onOpenPlant(plant.id)}
          groups={[
            { id: 'due', label: 'Needs water', dot: 'sky' },
            { id: 'fine', label: 'Fine for now', dot: 'emerald' },
          ]}
          groupOf={plant => (nextOf(plant) <= today ? 'due' : 'fine')}
          groupName="Watering"
          initialSort={{ key: 'next', direction: 'asc' }}
          columns={[
            {
              key: 'title',
              header: 'Plant',
              cell: plant => (
                <span className="flex items-center gap-2.5">
                  <InitialMarkBlock name={plant.title} size={22} />
                  <TableCellBlock primary={<span className="font-semibold">{plant.title}</span>} secondary={plant.room || undefined} />
                </span>
              ),
              sortValue: plant => plant.title,
            },
            {
              key: 'last',
              header: 'Last watered',
              cell: plant => (lastWatered[plant.id] ? <TableCellBlock primary={formatTabDayBlock(lastWatered[plant.id])} secondary={formatTabDayFromNowBlock(lastWatered[plant.id])} /> : 'Never'),
              sortValue: plant => lastWatered[plant.id] ?? '',
              hideOnPhone: true,
            },
            {
              key: 'next',
              header: 'Next',
              cell: plant => <TableCellBlock primary={formatTabDayFromNowBlock(nextOf(plant))} secondary={`every ${plant.every_days ?? 7} days`} tone={nextOf(plant) < today ? 'warn' : null} />,
              sortValue: plant => nextOf(plant),
            },
          ]}
          rowActions={plant => [
            { key: 'water', label: 'Watered today', onClick: () => void water(plant) },
            { key: 'aside', label: 'Set aside', destructive: true, onClick: () => void garden.setAside(plant.id, true) },
          ]}
        />
        {dueNow.length > 0 && (
          <p className="flex items-center gap-1.5 text-label text-muted-foreground">
            <Droplets className="h-3.5 w-3.5" />
            Open a row's menu and choose “Watered today”, or open the plant.
          </p>
        )}
      </DataStateBlock>
    </TabPageBlock>
  )
}
