import { ChevronDown } from 'lucide-react'
import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { cn } from '@/lib/utils'

const PRESS = 'ltm-touch-reach flex h-full items-center rounded-press hover:bg-foreground/[0.06] active:bg-foreground/[0.1]'

/**
 * What belongs to the shared table, in the middle of its bar: a feature of its own, not one of the tools. While
 * something is asked in it, it says that, with a cross. Where it is narrow it takes a line of its own (themes/table.css).
 */
export function DataTableExtraTabsBlock<T>({ table: { extras, view } }: { table: DataTableNowBlock<T> }) {
  return extras.all.map((extra) => {
    const { key, label, icon: Icon, note, asked } = extra
    const isOpen = key === extras.openKey
    const said = asked?.words ?? note?.(view.counted)
    return (
      <span key={key} className={cn('ltm-table-extra flex h-7 min-w-0 items-center rounded-press', isOpen && 'bg-foreground/[0.06]')}>
        <button type="button" aria-expanded={isOpen} onClick={() => extras.toggle(key)} className={cn(PRESS, FOCUS_RING_CLASS_BLOCK, 'min-w-0 flex-1 gap-1.5 px-2.5 text-foreground')}>
          <Icon aria-hidden className="h-4 w-4 shrink-0" />
          <span className="shrink-0 whitespace-nowrap font-semibold">{label}</span>
          {said && <span className={cn('min-w-0 truncate', asked ? 'font-medium' : 'ltm-table-extra-note text-muted-foreground')}> {!asked && '· '}{said}</span>}
          <ChevronDown aria-hidden className={cn('ltm-table-extra-more ml-auto h-4 w-4 shrink-0 text-muted-foreground', isOpen && 'rotate-180')} />
        </button>
        {asked && (
          <IconButtonBlock icon={APP_ICONS.close} label={`Clear ${label}`} size="sm" onClick={() => extras.clear(extra)} />
        )}
      </span>
    )
  })
}

/** The one that is open, between the shared table's bar and its headings. */
export function DataTableExtrasBlock<T>({ table: { asked, extras, view } }: { table: DataTableNowBlock<T> }) {
  return extras.made.map(({ extra, round }) => (
    <section
      key={round}
      aria-label={extra.label}
      data-not-text=""
      hidden={extra.key !== extras.openKey}
      className={cn('shrink-0', asked.bare ? 'pb-3' : 'border-b border-border/70 px-3.5 py-3', asked.maxHeight === 'fill' && 'max-h-[60%] overflow-y-auto')}
    >
      {extra.draw(view.counted)}
    </section>
  ))
}
