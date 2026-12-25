import { useMemo, useState } from 'react'
import { Columns2, ListChecks, Trophy } from 'lucide-react'
import { InitialMarkBlock, TabWorkspaceBlock, useTabPlaceBlock, type WorkspaceNavSectionBlock } from '@/kit/UIKit'
import { changedValuesBlock, useTabSettingsBlock, useTabThingsBlock } from '@/kit/DataKit'
import AsideDialogBlock from './AsideDialogBlock'
import BestPageBlock from './BestPageBlock'
import ComparePageBlock from './ComparePageBlock'
import LaptopPageBlock from './LaptopPageBlock'
import LaptopPanelBlock from './LaptopPanelBlock'
import StagesPageBlock from './StagesPageBlock'
import { SETTINGS, STAGES, STAGE_LABEL, TAB, WISHES, laptops, type Laptop, type Stage } from './laptopsBlock'
import { rankThings } from './rankBlock'

// ─────────────────────────────────────────────────────────────────────────────
// REFERENCE TAB: choosing between a few things.
//
//   sidebar   three views, then the laptops by how far each has come
//   Best      the one that suits best and why, a slider between two wishes, all of them in order
//   Compare   two side by side
//   Stages    a board, whose last column asks why a laptop is out
//   a laptop  its own page
// ─────────────────────────────────────────────────────────────────────────────

type Selection = { kind: 'best' | 'stages' } | { kind: 'compare'; pair?: [string, string] } | { kind: 'laptop'; id: string }

export default function LaptopsTabOrch() {
  const shop = useTabThingsBlock(laptops)
  const [settings, setSettings] = useTabSettingsBlock(TAB, SETTINGS)
  const [selection, setSelection] = useTabPlaceBlock<Selection>(TAB, { kind: 'best' })
  const [editing, setEditing] = useState<'new' | Laptop | null>(null)
  const [leaving, setLeaving] = useState<Laptop | null>(null)
  /** Where the slider is while it is moved; saved once it is let go. */
  const [moving, setMoving] = useState<number | null>(null)

  const secondCounts = moving ?? settings.second_counts
  const ranking = useMemo(() => rankThings(shop.things, WISHES, secondCounts), [shop.things, secondCounts])
  const open = (id: string) => setSelection({ kind: 'laptop', id })
  const add = () => setEditing('new')
  const move = async (laptop: Laptop, stage: Stage) => {
    await shop.update(laptop.id, { stage })
    if (laptop.setAside) await shop.setAside(laptop.id, false)
  }

  const itemOf = (laptop: Laptop) => ({
    id: laptop.id,
    label: laptop.title,
    leading: <InitialMarkBlock name={laptop.title} />,
    phoneLeading: <InitialMarkBlock name={laptop.title} size={22} />,
    active: selection.kind === 'laptop' && selection.id === laptop.id,
    onSelect: () => open(laptop.id),
  })
  const sections: WorkspaceNavSectionBlock[] = [
    {
      id: 'views',
      label: 'Laptops',
      items: ([['best', 'Best', Trophy], ['compare', 'Compare', Columns2], ['stages', 'Stages', ListChecks]] as const)
        .map(([kind, label, icon]) => ({ id: kind, label, icon, active: selection.kind === kind, onSelect: () => setSelection({ kind }) })),
    },
    {
      id: 'laptops',
      label: 'By stage',
      groups: [
        ...STAGES.map(stage => ({ id: stage as string, label: STAGE_LABEL[stage], members: shop.things.filter(laptop => laptop.stage === stage), startsOpen: true })),
        { id: 'aside', label: 'Set aside', members: shop.aside, startsOpen: false },
      ].filter(group => group.members.length > 0).map(({ members, ...group }) => ({ ...group, count: String(members.length), items: members.map(itemOf) })),
    },
  ]

  return (
    <TabWorkspaceBlock tab={TAB} title="Laptops" sections={sections}>
      {selection.kind === 'laptop' ? (
        <LaptopPageBlock
          key={selection.id}
          laptop={[...shop.things, ...shop.aside].find(laptop => laptop.id === selection.id) ?? null}
          loading={shop.status === 'loading'}
          ranked={ranking.ranked}
          onChange={patch => void shop.update(selection.id, patch)}
          onEdit={setEditing}
          onMove={(laptop, stage) => void move(laptop, stage)}
          onSetAside={setLeaving}
          onCompare={(id, other) => setSelection({ kind: 'compare', pair: [id, other] })}
          onBack={() => setSelection({ kind: 'best' })}
        />
      ) : selection.kind === 'compare' ? (
        <ComparePageBlock shop={shop} ranking={ranking} pair={selection.pair} onPair={pair => setSelection({ kind: 'compare', pair })} onOpen={open} onAdd={add} />
      ) : selection.kind === 'stages' ? (
        <StagesPageBlock shop={shop} onOpen={open} onAdd={add} onMove={(laptop, stage) => void move(laptop, stage)} onSetAside={setLeaving} />
      ) : (
        <BestPageBlock
          shop={shop}
          ranking={ranking}
          secondCounts={secondCounts}
          onWeigh={setMoving}
          onWeighed={(next) => { setSettings({ second_counts: next }); setMoving(null) }}
          onOpen={open}
          onAdd={add}
          onCompare={pair => setSelection({ kind: 'compare', pair })}
          onSetAside={setLeaving}
        />
      )}
      {editing && (
        <LaptopPanelBlock
          laptop={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (values) => {
            if (editing !== 'new') {
              await shop.update(editing.id, changedValuesBlock(editing, values))
              setEditing(null)
              return
            }
            const added = await shop.add(values)
            if (!added) return
            setEditing(null)
            open(added.id)
          }}
        />
      )}
      {leaving && (
        <AsideDialogBlock
          laptop={leaving}
          onClose={() => setLeaving(null)}
          onSetAside={async (because) => {
            await shop.update(leaving.id, { aside_because: because })
            await shop.setAside(leaving.id, true)
            setLeaving(null)
          }}
        />
      )}
    </TabWorkspaceBlock>
  )
}
