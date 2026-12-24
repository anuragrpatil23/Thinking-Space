import { useState } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HeadingBlock, type HeadingLevelBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

/** A table: section title, then a header row of column labels. Labels after
 *  the second column are numbers, so they right-align over their values. */
export function RunTableBlock({
  title,
  level = 'group',
  grid,
  head,
  right,
  children,
}: {
  title: string
  /** `label` for a table that is a part of Finished. */
  level?: HeadingLevelBlock
  grid: string
  head: string[]
  right?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section>
      <HeadingBlock level={level} className="px-1" trailing={right}>{title}</HeadingBlock>
      <div className={cn(grid, 'border-b border-border/50 px-1 pb-1 text-micro text-muted-foreground/80')}>
        {head.map((label, i) => (
          <span key={i} className={cn('truncate', i >= 3 && 'text-right')}>{label}</span>
        ))}
      </div>
      <div className="divide-y divide-border/40">{children}</div>
    </section>
  )
}

/** One table row. The row toggles its detail view; cancel, when given, is its
 *  own button in the last cell, quiet until the row is hovered. */
export function RunRowBlock({
  grid,
  cells,
  onToggle,
  onCancel,
  cancelTitle,
}: {
  grid: string
  cells: React.ReactNode[]
  onToggle: () => void
  onCancel?: () => void
  cancelTitle?: string
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onToggle}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle() } }}
      className={cn(grid, 'group px-1 py-1.5 tabular-nums hover:bg-muted/30')}
    >
      {cells.map((cell, i) => (
        <span
          key={i}
          className={cn(
            'min-w-0 truncate',
            i === 0 && 'flex justify-center',
            i === 2 && 'text-micro text-muted-foreground',
            i >= 3 && 'text-right text-muted-foreground',
          )}
        >
          {cell}
        </span>
      ))}
      {onCancel && (
        <span className="flex justify-center">
          <IconButtonBlock
            size="sm"
            icon={X}
            label={cancelTitle ?? 'Cancel'}
            className="-my-1.5 opacity-60 focus-visible:opacity-100 group-hover:opacity-100"
            onClick={e => { e.stopPropagation(); onCancel() }}
          />
        </span>
      )}
    </div>
  )
}

/** One labelled block of the exchange. Collapsed by default for everything but
 *  the output: the prompt is usually long and usually not why you opened this. */
export function PayloadSection({
  label,
  text,
  defaultOpen = false,
}: {
  label: string
  text?: string
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  if (!text) return null
  return (
    <div className="border-t border-border/40 pt-2">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex w-full items-center gap-1.5 text-left text-caption text-muted-foreground transition-colors hover:text-foreground"
      >
        <span className="tabular-nums opacity-60">{open ? '▾' : '▸'}</span>
        {label}
        <span className="ml-auto tabular-nums opacity-60">{text.length.toLocaleString()} ch</span>
      </button>
      {open && (
        <pre className="mt-1.5 max-h-72 overflow-auto whitespace-pre-wrap rounded-control bg-muted/60 p-2 text-micro leading-relaxed text-foreground/80">
          {text}
        </pre>
      )}
    </div>
  )
}
