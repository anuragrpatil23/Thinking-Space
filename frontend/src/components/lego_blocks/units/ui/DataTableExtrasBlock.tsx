import { ChevronDown } from 'lucide-react'
import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { TONE_CLASS_BLOCK, type ToneBlock } from '@/components/lego_blocks/units/ui/toneClassBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

const PRESS = 'ltm-touch-reach flex h-full items-center rounded-press hover:bg-foreground/[0.06] active:bg-foreground/[0.1]'

/**
 * What belongs to the shared table, in the middle of its bar: a feature of its own, not one of the tools. While
 * something is asked in it, it says that, with a cross. Where it is narrow it takes a line of its own (themes/table.css).
 */
export function DataTableExtraTabsBlock<T>({ table: { extras, view } }: { table: DataTableNowBlock<T> }) {
  return extras.all.map((extra) => {
    const { key, label, icon: Icon, note, asked, tone } = extra
    const isOpen = key === extras.open?.key
    const said = asked?.words ?? note?.(view.counted)
    return (
      <span key={key} className={cn('ltm-table-extra flex h-7 min-w-0 items-center rounded-press', isOpen && !(tone && extras.all.length === 1) && 'bg-foreground/[0.06]')}>
        <button type="button" data-extra-press={key} aria-expanded={isOpen} onClick={() => extras.toggle(key)} className={cn(PRESS, FOCUS_RING_CLASS_BLOCK, 'min-w-0 flex-1 gap-1.5 px-2.5 text-foreground')}>
          <Icon aria-hidden className={cn('h-4 w-4 shrink-0', tone && TONE_CLASS_BLOCK[tone].text)} />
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

/** The colour of the tab in the middle, and of the card under it: the open one's, or that of the only one there is. */
export const tableExtraToneBlock = (extras: { all: Array<{ tone?: ToneBlock }>; open: { tone?: ToneBlock } | null }): string | false => {
  const tone = extras.open ? extras.open.tone : extras.all.length === 1 && extras.all[0].tone
  return tone ? cn('ltm-table-toned', `ltm-tint-${tone}`) : false
}

/** The one that is open, on a card of its own under its tab, over the table and the table's controls. */
export function DataTableExtrasBlock<T>({ table: { asked, extras, view } }: { table: DataTableNowBlock<T> }) {
  const { made, open } = extras
  if (made.length === 0) return null
  return (
    <div data-table-extra="" hidden={!open} onKeyDown={extras.onKeyDown} className={cn('ltm-table-extra-card min-w-0', !asked.bare && ['relative overflow-clip', WORKSPACE_PANEL_CLASS_BLOCK, tableExtraToneBlock(extras)], asked.maxHeight === 'fill' && 'min-h-0 overflow-y-auto')}>
      {made.map(({ extra, round }) => (
        <section key={round} aria-label={extra.label} hidden={extra !== open} className={asked.bare ? 'pt-1' : 'px-3.5 py-3'}>
          {extra.draw(view.counted)}
        </section>
      ))}
    </div>
  )
}
