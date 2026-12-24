import { useState, type ReactNode } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { useCutEdgesBlock } from '@/components/lego_blocks/hooks/shared/useCutEdgesBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { panelClassBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

export interface BoardColumnBlock {
  id: string
  title: string
}

/**
 * Columns of cards, for things that move through a few stages (To read →
 * Reading → Done). A card is dragged to another column with a mouse; on a
 * touch screen, and for the keyboard, every card also has a "Move to" menu,
 * so nothing depends on dragging.
 *
 * The board does not keep the order within a column: cards show in the order
 * given. Use it for three to five stages; more will not fit a screen. A column is
 * 272 px, and narrows to 192 before the board scrolls sideways; the side with more
 * fades out, and a button at the right brings it.
 */
export function BoardBlock<T>({
  columns,
  items,
  itemKey,
  columnOf,
  onMove,
  renderCard,
  onCardClick,
  onAdd,
  emptyText = 'Nothing here',
}: {
  columns: BoardColumnBlock[]
  items: T[]
  itemKey: (item: T) => string
  /** Which column an item is in (the id of one of `columns`). */
  columnOf: (item: T) => string
  /** Save the item's new column (`update(id, { status: columnId })`). */
  onMove: (item: T, columnId: string) => void
  /** The inside of a card: a title and a line or two. The board draws the card's frame. */
  renderCard: (item: T) => ReactNode
  onCardClick?: (item: T) => void
  /** Shows a "+" on each column to add an item straight into it. */
  onAdd?: (columnId: string) => void
  emptyText?: string
}) {
  const { isPhone } = useTabLayoutBlock()
  const { ref: strip, onScroll } = useCutEdgesBlock(columns.length)
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const byKey = new Map(items.map(item => [itemKey(item), item]))

  return (
    <div className="relative">
      <div ref={strip} onScroll={onScroll} className={cn('peer flex gap-3', isPhone ? 'flex-col' : 'ltm-cut-edges items-start overflow-x-auto pb-2')}>
        {columns.map((column) => {
          const cards = items.filter(item => columnOf(item) === column.id)
          return (
            <section
              key={column.id}
              aria-label={column.title}
              onDragOver={(event) => {
                if (!dragging) return
                event.preventDefault()
                setOver(column.id)
              }}
              onDragLeave={() => setOver(current => (current === column.id ? null : current))}
              onDrop={(event) => {
                event.preventDefault()
                const item = dragging ? byKey.get(dragging) : undefined
                if (item && columnOf(item) !== column.id) onMove(item, column.id)
                setDragging(null)
                setOver(null)
              }}
              className={cn(
                'flex flex-col gap-2 rounded-panel bg-border/50 p-2 transition-colors',
                isPhone ? 'w-full' : 'min-w-48 shrink grow-0 basis-[272px]',
                over === column.id && 'bg-muted-foreground/25',
              )}
            >
              <header className="flex items-center justify-between gap-2 px-1.5 pt-1">
                <h3 className="text-label font-semibold text-foreground">
                  {column.title}
                  <span className="ml-1.5 font-normal tabular-nums text-muted-foreground">{cards.length}</span>
                </h3>
                {onAdd && (
                  <IconButtonBlock size="sm" icon={Plus} label={`Add to ${column.title}`} className="-my-1" onClick={() => onAdd(column.id)} />
                )}
              </header>
              {cards.length === 0 && <p className="px-1.5 pb-2 pt-1 text-label text-muted-foreground/80">{emptyText}</p>}
              {cards.map((item) => {
                const key = itemKey(item)
                const moves = columns.filter(target => target.id !== column.id).map(target => ({
                  key: target.id,
                  label: `Move to ${target.title}`,
                  onClick: () => onMove(item, target.id),
                }))
                return (
                  <article
                    key={key}
                    draggable={!isPhone}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', key)
                      setDragging(key)
                    }}
                    onDragEnd={() => {
                      setDragging(null)
                      setOver(null)
                    }}
                    className={cn(
                      panelClassBlock({ dragged: dragging === key }),
                      'group flex items-start gap-1 rounded-control p-2.5',
                      !isPhone && 'cursor-grab active:cursor-grabbing',
                    )}
                  >
                    {onCardClick ? (
                      <button type="button" onClick={() => onCardClick(item)} className="flex min-w-0 flex-1 flex-col items-stretch rounded text-left text-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {renderCard(item)}
                      </button>
                    ) : <div className="min-w-0 flex-1 text-body">{renderCard(item)}</div>}
                    {moves.length > 0 && <OverflowMenuButtonBlock entries={moves} title="Move" className="-mr-1 -mt-1 shrink-0 p-1" />}
                  </article>
                )
              })}
            </section>
          )
        })}
      </div>
      {/* A column can end just where the board does: then only this says that another comes. */}
      <div className="absolute right-0 top-1.5 hidden rounded-full bg-card shadow-float peer-data-[cut~=right]:block">
        <IconButtonBlock size="sm" icon={ChevronRight} label="More columns" onClick={() => strip.current?.scrollBy({ left: strip.current.clientWidth, behavior: 'smooth' })} />
      </div>
    </div>
  )
}
