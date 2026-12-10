import { useMemo } from 'react'
import { BOARD_FILL_BLOCK, BOARD_HAND_FONT_STYLE_BLOCK, BOARD_HAND_ORANGE_BLOCK } from '@/components/lego_blocks/units/ui/boardPaletteBlock'
import {
  LINKED_BOARD_BOX_HEIGHT_BLOCK,
  LINKED_BOARD_BOX_WIDTH_BLOCK,
  LINKED_BOARD_LEFT_BLOCK,
  type LinkedBoardLayoutBlock,
} from '@/services/lego_blocks/units/linkedBoardLayoutBlock'
import { cn } from '@/lib/utils'

// Things that grew out of one another, as a Freeform board: pale square boxes
// with no borders, one fill per kind of thing, an arrow from each to what it
// led to, the day in handwriting down the left. A thing that was set aside is
// grey and dashed, the one mark of a branch that stopped. Only the title is a
// button, so the rest of a box drags the canvas.
//
// It draws at the board's own size; put it inside a FreeformCanvasOrch (or a
// BoardSheetBlock) to move and zoom it. The places come from
// layoutLinkedBoardBlock. First built as si-research's project board.

export type BoardFillBlock = keyof typeof BOARD_FILL_BLOCK

export interface LinkedBoardBoxBlock {
  /** A quiet word above the title: what kind of thing it is. */
  kind: string
  title: string
  /** One fill per kind of thing, kept the same everywhere that kind appears. */
  fill: BoardFillBlock
  /** Set aside: drawn grey and dashed, whatever its fill. */
  parked?: boolean
  /** Small quiet text on the right of the kind: "2 briefs". */
  note?: string
  /** How many more things hang off this one that are not shown; draws a "+3" that opens them. */
  branches?: number
  branchesOpen?: boolean
}

function dayWord(day: string): string {
  if (!day) return 'no date'
  return new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function LinkedBoardBlock({
  title,
  layout,
  boxOf,
  isDashedLink,
  selected,
  onSelect,
  onToggleBranch,
}: {
  /** The board's head, above where it starts: the project, the question. */
  title?: string
  layout: LinkedBoardLayoutBlock
  /** What to draw in the box with this id. */
  boxOf: (id: string) => LinkedBoardBoxBlock
  /** A link of a second kind (one thing presenting another, rather than growing out of it) is dashed. */
  isDashedLink?: (from: string, to: string) => boolean
  selected: string | null
  onSelect: (id: string) => void
  onToggleBranch?: (id: string) => void
}) {
  const at = useMemo(() => new Map(layout.boxes.map(box => [box.id, box])), [layout])
  return (
    <div className="relative" style={{ width: layout.width, height: layout.height }}>
      <svg className="pointer-events-none absolute inset-0" width={layout.width} height={layout.height} aria-hidden="true">
        <defs>
          <marker id="linked-board-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0 L8 4 L0 8 z" fill="#8a8a8e" />
          </marker>
        </defs>
        {layout.links.map((link) => {
          const from = at.get(link.from)
          const to = at.get(link.to)
          if (!from || !to) return null
          const x1 = from.x + LINKED_BOARD_BOX_WIDTH_BLOCK / 2
          const y1 = from.y + LINKED_BOARD_BOX_HEIGHT_BLOCK
          const x2 = to.x + LINKED_BOARD_BOX_WIDTH_BLOCK / 2
          const y2 = to.y - 2
          const bend = Math.max(24, (y2 - y1) / 2)
          return (
            <path
              key={`${link.from}>${link.to}`}
              d={`M${x1} ${y1} C${x1} ${y1 + bend}, ${x2} ${y2 - bend}, ${x2} ${y2}`}
              fill="none"
              stroke="#8a8a8e"
              strokeWidth={1.4}
              strokeDasharray={isDashedLink?.(link.from, link.to) ? '5 4' : undefined}
              markerEnd="url(#linked-board-arrow)"
            />
          )
        })}
      </svg>

      {title && (
        <h2
          className={cn('absolute top-8 whitespace-nowrap px-8 py-3 text-center text-[24px] font-semibold leading-snug text-zinc-900 dark:text-zinc-50', BOARD_FILL_BLOCK.idea)}
          style={{ left: LINKED_BOARD_LEFT_BLOCK, minWidth: LINKED_BOARD_BOX_WIDTH_BLOCK }}
        >
          {title}
        </h2>
      )}

      {/* The time line: from under each day down to the next */}
      {/* Keyed by place, not by day: a thing dated before what it grew out of sits lower, so a day can come round twice. */}
      {layout.days.slice(0, -1).map((mark, index) => (
        <div
          key={`line-${index}`}
          aria-hidden
          className="absolute left-[37px] w-[3px] rounded-full"
          style={{ top: mark.y + 36, height: Math.max(0, layout.days[index + 1].y - mark.y - 42), backgroundColor: BOARD_HAND_ORANGE_BLOCK }}
        />
      ))}

      {layout.days.map((mark, index) => (
        <div key={`day-${index}`} className="absolute left-6 whitespace-nowrap text-[22px] leading-none" style={{ top: mark.y + 6, ...BOARD_HAND_FONT_STYLE_BLOCK, color: BOARD_HAND_ORANGE_BLOCK }}>
          {dayWord(mark.day)}
        </div>
      ))}

      {layout.boxes.map(({ id, x, y }) => {
        const box = boxOf(id)
        const branches = box.branches ?? 0
        const open = box.branchesOpen ?? false
        return (
          // White under the fill, so a link passing behind a box stays hidden.
          <div key={id} className="absolute bg-white dark:bg-zinc-950" style={{ left: x, top: y, width: LINKED_BOARD_BOX_WIDTH_BLOCK, height: LINKED_BOARD_BOX_HEIGHT_BLOCK }}>
            <div
              className={cn(
                'flex h-full flex-col px-3 py-2 text-zinc-900 dark:text-zinc-100',
                box.parked ? 'border border-dashed border-zinc-400 bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400' : BOARD_FILL_BLOCK[box.fill],
                selected === id && 'outline outline-2 outline-offset-2 outline-zinc-800 dark:outline-zinc-200',
              )}
            >
              <div className="flex items-baseline justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                <span>{box.kind}</span>
                {box.note && <span>{box.note}</span>}
              </div>
              <button
                type="button"
                onClick={() => onSelect(id)}
                title={box.title}
                className="mt-1 line-clamp-3 text-left text-[14px] font-medium leading-snug decoration-1 underline-offset-2 first-letter:uppercase hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
              >
                {box.title}
              </button>
            </div>
            {branches > 0 && onToggleBranch && (
              <button
                type="button"
                aria-expanded={open}
                onClick={() => onToggleBranch(id)}
                title={open ? 'Fold the side branches' : `Show ${branches} more`}
                className="absolute left-full top-1/2 z-[1] ml-1 min-w-[30px] -translate-y-1/2 rounded-full bg-zinc-200 px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100"
              >
                {open ? '−' : `+${branches}`}
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
