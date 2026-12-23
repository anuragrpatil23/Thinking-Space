import { useEffect, useState } from 'react'
import { Droplets } from 'lucide-react'
import { InitialMarkBlock, TabWorkspaceBlock, toTabDayBlock, useTabPlaceBlock, type WorkspaceNavSectionBlock } from '@/components/kit/UIKit'
import { loadTabLogRowsOrch, useTabThingsBlock } from '@/components/kit/DataKit'
import AddPlantDialogBlock from './AddPlantDialogBlock'
import PlantPageBlock from './PlantPageBlock'
import TodayPageBlock from './TodayPageBlock'
import { nextWaterDay, plants, wateringOf } from './plantsBlock'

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
  const [selection, setSelection] = useTabPlaceBlock<Selection>('starter-plants', { kind: 'today' })
  const [adding, setAdding] = useState(false)

  // The last watering day of every plant, read from each plant's own log. Read
  // again whenever the list of plants changes or a watering is written.
  const [lastWatered, setLastWatered] = useState<Record<string, string | null>>({})
  const [wateringVersion, setWateringVersion] = useState(0)
  const plantIds = garden.things.map(plant => plant.id).join(',')
  useEffect(() => {
    let live = true
    void Promise.all(garden.things.map(async (plant) => {
      const rows = await loadTabLogRowsOrch(wateringOf(plant.id))
      const days = rows.map(row => row.day).filter((day): day is string => day !== null).sort()
      return [plant.id, days[days.length - 1] ?? null] as const
    })).then((pairs) => {
      if (live) setLastWatered(Object.fromEntries(pairs))
    })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- plantIds stands for garden.things
  }, [plantIds, wateringVersion])

  const today = toTabDayBlock()
  const due = (plantId: string) => {
    const plant = garden.things.find(entry => entry.id === plantId)
    return plant ? nextWaterDay(plant, lastWatered[plantId] ?? null) <= today : false
  }
  const dueCount = garden.things.filter(plant => due(plant.id)).length
  const selected = selection.kind === 'plant' ? [...garden.things, ...garden.aside].find(plant => plant.id === selection.id) ?? null : null
  const rooms = [...new Set(garden.things.map(plant => plant.room || 'No room yet'))].sort()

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
        const members = garden.things.filter(plant => (plant.room || 'No room yet') === room)
        return {
          id: room,
          label: room,
          count: String(members.length),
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
    <TabWorkspaceBlock tab="starter-plants" title="Plants" sections={sections}>
      {selection.kind === 'plant' ? (
        <PlantPageBlock
          // A different plant is a different page: its log and journal are loaded afresh.
          key={selection.id}
          plant={selected}
          loading={garden.status === 'loading'}
          onWatered={() => setWateringVersion(version => version + 1)}
          onSetAside={aside => selected && void garden.setAside(selected.id, aside)}
          onBack={() => setSelection({ kind: 'today' })}
        />
      ) : (
        <TodayPageBlock
          garden={garden}
          lastWatered={lastWatered}
          onOpenPlant={id => setSelection({ kind: 'plant', id })}
          onAdd={() => setAdding(true)}
          onWatered={() => setWateringVersion(version => version + 1)}
        />
      )}
      {adding && (
        <AddPlantDialogBlock
          onClose={() => setAdding(false)}
          onAdd={async (values) => {
            const added = await garden.add(values)
            if (!added) return
            setAdding(false)
            setSelection({ kind: 'plant', id: added.id })
          }}
        />
      )}
    </TabWorkspaceBlock>
  )
}
