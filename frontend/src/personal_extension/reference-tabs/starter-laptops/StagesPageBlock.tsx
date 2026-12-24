import { ListChecks, Plus } from 'lucide-react'
import { BoardBlock, DataStateBlock, EmptyStateBlock, TabPageBlock } from '@/kit/UIKit'
import type { UseTabThingsBlock } from '@/kit/DataKit'
import { STAGES, STAGE_LABEL, figuresOf, type Laptop, type Stage, type laptops } from './laptopsBlock'

// The same laptops as a board. The last column is no stage: a laptop dropped there is set aside, with a reason.

const COLUMNS = [...STAGES.map(stage => ({ id: stage as string, title: STAGE_LABEL[stage] })), { id: 'aside', title: 'Set aside' }]

export default function StagesPageBlock({ shop, onOpen, onAdd, onMove, onSetAside }: {
  shop: UseTabThingsBlock<typeof laptops.fields>
  onOpen: (id: string) => void
  onAdd: () => void
  onMove: (laptop: Laptop, stage: Stage) => void
  onSetAside: (laptop: Laptop) => void
}) {
  const all = [...shop.things, ...shop.aside]
  const addAction = { key: 'add', label: 'Add laptop', icon: Plus, primary: true, onClick: onAdd }
  return (
    <TabPageBlock wide title="Stages" description="How far you have come with each laptop." actions={[addAction]}>
      <DataStateBlock
        status={shop.status}
        error={shop.error}
        onRetry={shop.reload}
        unreadable={shop.unreadable}
        isEmpty={all.length === 0}
        empty={<EmptyStateBlock icon={ListChecks} title="No laptops yet" description="Add one and it stands under To try." action={addAction} />}
      >
        <BoardBlock
          columns={COLUMNS}
          items={all}
          itemKey={laptop => laptop.id}
          columnOf={laptop => (laptop.setAside ? 'aside' : laptop.stage)}
          onMove={(laptop, column) => (column === 'aside' ? onSetAside(laptop) : onMove(laptop, column as Stage))}
          onCardClick={laptop => onOpen(laptop.id)}
          renderCard={laptop => (
            <>
              <span className="block font-medium">{laptop.title}</span>
              <span className="mt-0.5 block text-label text-muted-foreground">{laptop.setAside && laptop.aside_because ? laptop.aside_because : figuresOf(laptop) || 'No figures yet'}</span>
            </>
          )}
        />
      </DataStateBlock>
    </TabPageBlock>
  )
}
