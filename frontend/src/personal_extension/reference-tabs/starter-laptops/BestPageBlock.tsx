import { Columns2, Laptop as LaptopIcon, Plus } from 'lucide-react'
import {
  Button, DataStateBlock, DataTableBlock, EmptyStateBlock, SliderFieldBlock, SummaryPanelBlock, TabPageBlock, TabPictureBlock,
  TabSectionBlock, TableCellBlock, WorkspacePanelBlock, formatTabCountBlock, type DataTableColumnBlock,
} from '@/kit/UIKit'
import type { UseTabThingsBlock } from '@/kit/DataKit'
import LaptopMarkBlock from './LaptopMarkBlock'
import LikesBlock from './LikesBlock'
import { STAGE_LABEL, TAB, WISHES, figuresOf, photoPathOf, type Laptop, type laptops } from './laptopsBlock'
import { comparedWith, type Ranking } from './rankBlock'

// The first view: which one is best for me, and why. The answer is the page's `lead`, so that it
// stands above the slider where the window is narrow.

const [FIRST, SECOND] = WISHES

export default function BestPageBlock({ shop, ranking, secondCounts, onWeigh, onWeighed, onOpen, onAdd, onCompare, onSetAside }: {
  shop: UseTabThingsBlock<typeof laptops.fields>
  ranking: Ranking<Laptop>
  secondCounts: number
  onWeigh: (next: number) => void
  onWeighed: (next: number) => void
  onOpen: (id: string) => void
  onAdd: () => void
  onCompare: (pair: [string, string]) => void
  onSetAside: (laptop: Laptop) => void
}) {
  const { ranked, lacking } = ranking
  const [best, next] = ranked
  const addAction = { key: 'add', label: 'Add laptop', icon: Plus, primary: true, onClick: onAdd }
  const answer = best && <BestCard best={best} next={next} onOpen={onOpen} onCompare={onCompare} />
  const placeOf = (laptop: Laptop) => ranked.indexOf(laptop) + 1 || null
  const columns: DataTableColumnBlock<Laptop>[] = [
    { key: 'place', header: 'Place', width: '76px', hideOnPhone: true, value: placeOf, cell: placeOf, blank: '', className: 'tabular-nums text-muted-foreground' },
    { key: 'title', header: 'Laptop', cell: laptop => <span className="flex items-center gap-3"><LaptopMarkBlock laptop={laptop} /><TableCellBlock primary={laptop.title} secondary={laptop.maker} /></span> },
    ...WISHES.map((wish): DataTableColumnBlock<Laptop> => ({
      key: wish.key, header: wish.label, align: 'right', value: wish.valueOf, className: 'whitespace-nowrap',
      cell: laptop => (wish.valueOf(laptop) === null ? null : wish.inWords(wish.valueOf(laptop)!)), blank: `No ${wish.label.toLowerCase()} yet`,
    })),
    { key: 'stage', header: 'Stage', needs: 560, value: laptop => STAGE_LABEL[laptop.stage], cell: laptop => STAGE_LABEL[laptop.stage] },
  ]
  return (
    <TabPageBlock
      title="Best"
      description="The laptop that suits you best, and how the others compare."
      meta={shop.things.length > 0 ? `${formatTabCountBlock(shop.things.length, 'laptop')} to choose from` : undefined}
      actions={[addAction]}
      lead={next && answer}
      aside={next && (
        <SummaryPanelBlock
          label="What matters to you"
          value={secondCounts === 50 ? 'Both the same' : `${secondCounts % 100 === 0 ? 'Only' : 'Mostly'} ${(secondCounts < 50 ? FIRST : SECOND).label.toLowerCase()}`}
          note="Move the slider, and the order follows."
        >
          <SliderFieldBlock
            ariaLabel={`How much ${SECOND.label.toLowerCase()} counts against ${FIRST.label.toLowerCase()}`}
            value={secondCounts}
            step={5}
            onChange={onWeigh}
            onDone={onWeighed}
            ends={[`${FIRST.label} ${100 - secondCounts}%`, `${SECOND.label} ${secondCounts}%`]}
            says={`${FIRST.label} ${100 - secondCounts}%, ${SECOND.label.toLowerCase()} ${secondCounts}%`}
            className="mt-3"
          />
        </SummaryPanelBlock>
      )}
    >
      <DataStateBlock
        status={shop.status}
        error={shop.error}
        onRetry={shop.reload}
        unreadable={shop.unreadable}
        isEmpty={shop.things.length === 0}
        empty={<EmptyStateBlock icon={LaptopIcon} title="No laptops yet" description={`Add the ones you are thinking about. With a ${FIRST.label.toLowerCase()} and a ${SECOND.label.toLowerCase()} for each, the best one for you stands here.`} action={addAction} />}
      >
        {!next && answer}
        <TabSectionBlock title={next ? 'All of them, best first' : 'All of them'}>
          <DataTableBlock
            rows={[...ranked, ...lacking]}
            rowKey={laptop => laptop.id}
            columns={columns}
            opensFrom="title"
            onRowClick={laptop => onOpen(laptop.id)}
            rowActions={laptop => [{ key: 'aside', label: 'Set aside…', destructive: true, onClick: () => onSetAside(laptop) }]}
            {...(lacking.length > 0 && { groups: [{ id: 'ranked', label: 'Ranked' }, { id: 'lacking', label: 'Not ranked: a figure is missing' }], groupOf: (laptop: Laptop) => (ranked.includes(laptop) ? 'ranked' : 'lacking') })}
          />
        </TabSectionBlock>
      </DataStateBlock>
    </TabPageBlock>
  )
}

function BestCard({ best, next, onOpen, onCompare }: { best: Laptop; next?: Laptop; onOpen: (id: string) => void; onCompare: (pair: [string, string]) => void }) {
  const photo = photoPathOf(best)
  const why = next && comparedWith(best, next, WISHES)
  return (
    <WorkspacePanelBlock className="flex flex-1 flex-wrap items-center gap-5 p-5">
      {photo && <TabPictureBlock tab={TAB} path={photo} title={best.title} maxHeight={240} />}
      <div className="flex min-w-60 flex-1 flex-col items-start gap-2">
        <span className="text-label text-muted-foreground">{next ? 'Best for you now' : 'The only one with both figures'}</span>
        <p className="text-page font-bold leading-tight tracking-tight">{best.title}</p>
        <p className="text-reading">{figuresOf(best)} · {STAGE_LABEL[best.stage]}</p>
        {why && <p className="text-reading text-muted-foreground">{why.charAt(0).toUpperCase() + why.slice(1)}, the next best.</p>}
        <LikesBlock laptop={best} />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => onOpen(best.id)}>Open laptop</Button>
          {next && <Button variant="outline" onClick={() => onCompare([best.id, next.id])}><Columns2 className="h-4 w-4" />Compare the first two</Button>}
        </div>
      </div>
    </WorkspacePanelBlock>
  )
}
