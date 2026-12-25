import { useState } from 'react'
import { Droplets } from 'lucide-react'
import { InitialMarkBlock, TabWorkspaceBlock, showTabErrorNoticeBlock, showTabNoticeBlock, toTabDayBlock, useTabPlaceBlock, type WorkspaceNavSectionBlock } from '@/kit/UIKit'
import { appendTabLogRowOrch, changedValuesBlock, useTabLoadBlock, useTabThingsBlock } from '@/kit/DataKit'
import PlantDialogBlock from './PlantDialogBlock'
import PlantPageBlock from './PlantPageBlock'
import TodayPageBlock from './TodayPageBlock'
import { LAST_WATERED, TAB, nextWaterDay, plants, wateringOf, type Plant } from './plantsBlock'

// ─────────────────────────────────────────────────────────────────────────────
// REFERENCE TAB: things that each gather their own history.
//
// The shape to copy when each item has more than one kind of fact around it:
// a plant with its watering days and a care journal, a car with its services
// and fuel, a client with meetings and invoices. It is how F9 keeps a company.
//
//   sidebar   one view (Today), then every plant, grouped by room, with a dot
//             on the ones that are due
//   Today     what needs doing, answered across all plants
//   a plant   its own page: its facts, its watering days, its journal
//
// plantsBlock.ts says what files a plant's folder holds, and why.
// ─────────────────────────────────────────────────────────────────────────────

type Selection = { kind: 'today' } | { kind: 'plant'; id: string }

export default function PlantsTabOrch() {
  const garden = useTabThingsBlock(plants)
  const [selection, setSelection] = useTabPlaceBlock<Selection>(TAB, { kind: 'today' })
  /** What the dialog is open on: a new plant, or one to change. */
  const [editing, setEditing] = useState<'new' | Plant | null>(null)

  // The last watering day of every plant, read from each plant's own log.
  const watered = useTabLoadBlock(LAST_WATERED)
  const lastWatered = watered.value?.days ?? {}

  const today = toTabDayBlock()
  const due = (plantId: string) => {
    const plant = garden.things.find(entry => entry.id === plantId)
    return plant && plantId in lastWatered ? nextWaterDay(plant, lastWatered[plantId] ?? null) <= today : false
  }
  const dueCount = garden.things.filter(plant => due(plant.id)).length
  const selected = selection.kind === 'plant' ? [...garden.things, ...garden.aside].find(plant => plant.id === selection.id) ?? null : null
  const rooms = [...new Set(garden.things.map(plant => plant.room || 'No room yet'))].sort()

  const water = async (plant: Plant) => {
    try {
      await appendTabLogRowOrch(wateringOf(plant.id), { day: today })
      showTabNoticeBlock({ text: `Watered ${plant.title}`, tone: 'good' })
      watered.reload()
    } catch (error) {
      showTabErrorNoticeBlock('Could not save', error)
    }
  }

  const sections: WorkspaceNavSectionBlock[] = [
    {
      id: 'views',
      label: 'Plants',
      items: [{ id: 'today', label: 'Today', icon: Droplets, trailing: dueCount > 0 ? String(dueCount) : undefined, active: selection.kind === 'today', onSelect: () => setSelection({ kind: 'today' }) }],
    },
    {
      id: 'plants',
      label: 'By room',
      trailing: `${dueCount}/${garden.things.length} due`,
      groups: rooms.map((room) => {
        const members = garden.things.filter(plant => (plant.room || 'No room yet') === room).sort((a, b) => a.title.localeCompare(b.title))
        return {
          id: room,
          label: room,
          count: String(members.length),
          startsOpen: true,
          items: members.map(plant => ({
            id: plant.id,
            label: plant.title,
            leading: <InitialMarkBlock name={plant.title} />,
            phoneLeading: <InitialMarkBlock name={plant.title} size={22} />,
            // The one thing worth seeing from the sidebar: this one is thirsty.
            trailing: due(plant.id) ? <span aria-label="Due for water" className="block h-[7px] w-[7px] rounded-full bg-info-vivid" /> : undefined,
            active: selection.kind === 'plant' && selection.id === plant.id,
            onSelect: () => setSelection({ kind: 'plant', id: plant.id }),
          })),
        }
      }),
    },
  ]

  return (
    <TabWorkspaceBlock tab={TAB} title="Plants" sections={sections}>
      {selection.kind === 'plant' ? (
        <PlantPageBlock
          // A different plant is a different page: its log and journal are loaded afresh.
          key={selection.id}
          plant={selected}
          loading={garden.status === 'loading'}
          onWatered={watered.reload}
          onSetAside={aside => selected && void garden.setAside(selected.id, aside)}
          onEdit={() => selected && setEditing(selected)}
          onPhoto={name => selected && void garden.update(selected.id, { photo: name })}
          onBack={() => setSelection({ kind: 'today' })}
        />
      ) : (
        <TodayPageBlock
          garden={garden}
          lastWatered={lastWatered}
          unreadable={watered.value?.unreadable ?? []}
          isReading={watered.status === 'loading'}
          onWater={water}
          onOpenPlant={id => setSelection({ kind: 'plant', id })}
          onAdd={() => setEditing('new')}
          onWatered={watered.reload}
        />
      )}
      {editing && (
        <PlantDialogBlock
          plant={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (values) => {
            if (editing !== 'new') {
              await garden.update(editing.id, changedValuesBlock(editing, values))
              setEditing(null)
              return
            }
            const added = await garden.add(values)
            if (!added) return
            setEditing(null)
            setSelection({ kind: 'plant', id: added.id })
          }}
        />
      )}
    </TabWorkspaceBlock>
  )
}
