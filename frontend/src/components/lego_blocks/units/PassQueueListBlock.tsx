import { cn } from '@/lib/utils'
import { PASS_ITEM_LABELS_BLOCK, type PassItemBlock, type PassItemStateBlock } from '@/services/lego_blocks/units/passQueueBlock'

// What is happening first: the company being fetched, then failures, then
// what was saved; the quiet outcomes after.
const ORDER_BLOCK: PassItemStateBlock[] = ['working', 'failed', 'retrying', 'fetched', 'waiting', 'no-new', 'not-covered', 'skipped']

const TONE_BLOCK: Record<PassItemStateBlock, string> = {
  working: 'text-sky-600 dark:text-sky-400',
  failed: 'text-destructive',
  retrying: 'text-warning',
  fetched: 'text-success',
  waiting: 'text-muted-foreground/70',
  'no-new': 'text-muted-foreground',
  'not-covered': 'text-muted-foreground/70',
  skipped: 'text-muted-foreground/70',
}

/** One pass's queue: each company (or article), where it stands, and what came of it. */
export function PassQueueListBlock({ items }: { items: PassItemBlock[] }) {
  // Articles need the width for their headline; companies fit three to a row
  const wide = items.some(item => item.label)
  if (items.length === 0) return <p className="mt-1.5 text-caption text-muted-foreground/70">Nothing in this pass.</p>
  const sorted = [...items].sort((a, b) => ORDER_BLOCK.indexOf(a.state) - ORDER_BLOCK.indexOf(b.state))
  return (
    <div className={cn('mt-2 grid max-h-64 gap-x-6 gap-y-1 overflow-y-auto rounded-lg bg-muted/50 px-3 py-2', wide ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3')}>
      {sorted.map(item => (
        <div key={item.ticker} className="flex min-w-0 items-baseline gap-2 text-label" title={item.detail}>
          <span className={cn('shrink-0 font-medium tabular-nums text-foreground/90', item.label ? 'min-w-0 max-w-[60%] truncate' : 'w-12')} title={item.label}>{item.label ?? item.ticker}</span>
          <span className={cn('shrink-0', TONE_BLOCK[item.state], item.state === 'working' && 'animate-pulse')}>{PASS_ITEM_LABELS_BLOCK[item.state]}</span>
          {item.detail && <span className="min-w-0 truncate text-muted-foreground">{item.detail}</span>}
        </div>
      ))}
    </div>
  )
}
