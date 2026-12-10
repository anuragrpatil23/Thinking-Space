import { useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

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
 * given. Use it for three to five stages; more will not fit a screen.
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
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const byKey = new Map(items.map(item => [itemKey(item), item]))

  return (
    <div className={cn('flex gap-3', isPhone ? 'flex-col' : 'items-start overflow-x-auto pb-2')}>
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
              'flex flex-col gap-2 rounded-xl bg-zinc-200/50 p-2 transition-colors dark:bg-zinc-900/60',
              isPhone ? 'w-full' : 'w-[272px] shrink-0',
              over === column.id && 'bg-zinc-300/60 dark:bg-zinc-800',
            )}
          >
            <header className="flex items-center justify-between gap-2 px-1.5 pt-1">
              <h3 className="text-[12px] font-semibold text-foreground">
                {column.title}
                <span className="ml-1.5 font-normal tabular-nums text-muted-foreground">{cards.length}</span>
              </h3>
              {onAdd && (
                <button type="button" aria-label={`Add to ${column.title}`} onClick={() => onAdd(column.id)} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <Plus className="h-4 w-4" />
                </button>
              )}
            </header>
            {cards.length === 0 && <p className="px-1.5 pb-2 pt-1 text-[12px] text-muted-foreground/80">{emptyText}</p>}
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
                    WORKSPACE_PANEL_CLASS_BLOCK,
                    'group flex items-start gap-1 rounded-lg p-2.5',
                    !isPhone && 'cursor-grab active:cursor-grabbing',
                    dragging === key && 'opacity-40',
                  )}
                >
                  {onCardClick ? (
                    <button type="button" onClick={() => onCardClick(item)} className="flex min-w-0 flex-1 flex-col items-stretch rounded text-left text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {renderCard(item)}
                    </button>
                  ) : <div className="min-w-0 flex-1 text-[13px]">{renderCard(item)}</div>}
                  {moves.length > 0 && <OverflowMenuButtonBlock entries={moves} title="Move" className="-mr-1 -mt-1 shrink-0 p-1" />}
                </article>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}
