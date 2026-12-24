import { Columns2, Plus } from 'lucide-react'
import { DataStateBlock, EmptyStateBlock, NumberGridBlock, SelectFieldBlock, TabPageBlock, TabPictureBlock, TextLinkBlock, WorkspacePanelBlock, type NumberGridRowBlock } from '@/kit/UIKit'
import type { UseTabThingsBlock } from '@/kit/DataKit'
import LikesBlock from './LikesBlock'
import { STAGE_LABEL, TAB, WISHES, photoPathOf, type Laptop, type laptops } from './laptopsBlock'
import { comparedWith, type Ranking } from './rankBlock'

// Two side by side: the best two until the person picks others. The better figure of a row is the bold one.

export default function ComparePageBlock({ shop, ranking, pair, onPair, onOpen, onAdd }: {
  shop: UseTabThingsBlock<typeof laptops.fields>
  ranking: Ranking<Laptop>
  pair?: [string, string]
  onPair: (pair: [string, string]) => void
  onOpen: (id: string) => void
  onAdd: () => void
}) {
  const all = [...ranking.ranked, ...ranking.lacking]
  // One that was set aside since gives its place to the best that is not here yet.
  const left = all.find(laptop => laptop.id === pair?.[0]) ?? all.find(laptop => laptop.id !== pair?.[1])
  const right = all.find(laptop => laptop.id === pair?.[1] && laptop !== left) ?? all.find(laptop => laptop !== left)
  const two = left && right ? [left, right] : []

  // Picking the one that stands on the other side swaps the two.
  const pick = (at: number, id: string) => {
    const other = two[1 - at].id === id ? two[at].id : two[1 - at].id
    onPair(at === 0 ? [id, other] : [other, id])
  }
  const rows: NumberGridRowBlock[] = [
    { key: 'photo', label: '', cells: two.map((laptop) => {
      const photo = photoPathOf(laptop)
      return photo ? <TabPictureBlock tab={TAB} path={photo} title={laptop.title} maxHeight={200} /> : 'No photo yet'
    }).map(value => ({ value })) },
    ...WISHES.map((wish): NumberGridRowBlock => {
      const values = two.map(wish.valueOf)
      const best = values.includes(null) || values[0] === values[1] ? null : Math[wish.best === 'lowest' ? 'min' : 'max'](...values as number[])
      return { key: wish.key, label: wish.label, cells: values.map(value => ({ value: value === null ? `No ${wish.label.toLowerCase()} yet` : wish.inWords(value), className: value !== null && value === best ? 'font-semibold' : 'text-muted-foreground' })) }
    }),
    { key: 'maker', label: 'Maker', cells: two.map(laptop => laptop.maker) },
    { key: 'stage', label: 'Stage', cells: two.map(laptop => STAGE_LABEL[laptop.stage]) },
    ...(['likes', 'dislikes'] as const).map((kind): NumberGridRowBlock => ({
      key: kind, label: kind === 'likes' ? 'Liked' : 'Not liked', cells: two.map(laptop => (laptop[kind].length > 0 ? { value: <LikesBlock laptop={laptop} only={kind} /> } : null)),
    })),
  ]
  return (
    <TabPageBlock
      title="Compare"
      description={left && right ? `${left.title}: ${comparedWith(left, right, WISHES)}.` : 'Two laptops side by side.'}
      toolbar={right && two.map((laptop, at) => (
        <SelectFieldBlock key={at} label={at === 0 ? 'This one' : 'Against'} className="min-w-0 max-w-64 flex-1" value={laptop.id} onChange={id => pick(at, id)} options={all.map(entry => ({ value: entry.id, label: entry.title }))} />
      ))}
    >
      <DataStateBlock
        status={shop.status}
        error={shop.error}
        onRetry={shop.reload}
        unreadable={shop.unreadable}
        isEmpty={!right}
        empty={<EmptyStateBlock icon={Columns2} title="Two are needed to compare" description="Add another laptop, and the two stand here side by side." action={{ label: 'Add laptop', icon: Plus, onClick: onAdd }} />}
      >
        <WorkspacePanelBlock className="p-4">
          <NumberGridBlock
            columns={two.map((laptop, at) => ({
              key: String(at),
              align: 'left' as const,
              className: 'w-[44%]',
              label: <TextLinkBlock onClick={() => onOpen(laptop.id)}>{laptop.title}</TextLinkBlock>,
            }))}
            rows={rows}
          />
        </WorkspacePanelBlock>
      </DataStateBlock>
    </TabPageBlock>
  )
}
