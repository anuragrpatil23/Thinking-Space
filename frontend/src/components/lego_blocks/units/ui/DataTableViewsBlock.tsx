import { cn } from '@/lib/utils'
import type { DataTableViewsBlock as Views } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'

/** A choice on the bar over the table: a wash under what is chosen, as under the look at its other end. */
const VIEW = cn(
  'ltm-touch-reach inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-press px-2.5 text-body text-muted-foreground transition-colors motion-reduce:transition-none',
  'hover:text-foreground active:bg-foreground/[0.1] aria-pressed:bg-foreground/[0.06] aria-pressed:font-medium aria-pressed:text-foreground',
  FOCUS_RING_CLASS_BLOCK,
)

/** Which rows a table shows, in the bar over its left corner. */
export function DataTableViewsBlock({ views }: { views: Views }) {
  return (
    <div role="group" aria-label={views.label} className="ltm-table-views flex min-w-0 items-center gap-0.5 overflow-x-auto">
      {views.options.map(({ value, label, count }) => (
        <button key={value} type="button" aria-pressed={value === views.value} onClick={() => views.onChange(value)} className={VIEW}>
          {label}
          {count !== undefined && <span className="ltm-table-view-count font-normal tabular-nums text-muted-foreground">{count.toLocaleString()}</span>}
        </button>
      ))}
    </div>
  )
}
