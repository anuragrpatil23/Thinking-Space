import { useCallback, useState, type MouseEvent } from 'react'
import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import type { useTableKeptViewsBlock } from '@/components/lego_blocks/hooks/units/useTableKeptViewsBlock'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { DataTableViewNameBlock } from '@/components/lego_blocks/units/ui/DataTableViewNameBlock'
import type { DataTableViewsBlock as Views } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { cn } from '@/lib/utils'

/** A choice on the bar over the table: a wash under what is chosen, as under the look at its other end. */
const VIEW = cn(
  'ltm-touch-reach inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-press px-2.5 text-body text-muted-foreground transition-colors motion-reduce:transition-none',
  'hover:text-foreground active:bg-foreground/[0.1] aria-pressed:bg-foreground/[0.06] aria-pressed:font-medium aria-pressed:text-foreground',
  FOCUS_RING_CLASS_BLOCK,
)

export type TableKeptViewsBlock = Pick<ReturnType<typeof useTableKeptViewsBlock>, 'kept' | 'on' | 'open' | 'leave' | 'rename' | 'update' | 'remove'>

/** Which rows a table shows, in the bar over its left corner: the page's own views, then those the person kept. */
export function DataTableViewsBlock({ views, own }: { views?: Views; own: TableKeptViewsBlock }) {
  const { kept, on } = own
  const hold = useHoldForMenuBlock()
  const [menu, setMenu] = useState<{ id: string; anchor: Element; at: { x: number; y: number } } | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; anchor: Element } | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  // A page with no views of its own has all its rows to go back to.
  const { label, value, options, onChange } = views ?? { label: 'Views', value: 'all', options: [{ value: 'all', label: 'All', count: undefined }], onChange: () => {} }
  const openMenu = (id: string) => (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    const box = event.currentTarget.getBoundingClientRect()
    // From the keyboard there is no pointer to open at.
    setMenu({ id, anchor: event.currentTarget, at: event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: box.left, y: box.bottom } })
  }
  const renamed = kept.find(one => one.id === renaming?.id)
  return (
    <div role="group" aria-label={label} className="ltm-table-views flex min-w-0 items-center gap-0.5 overflow-x-auto">
      {options.map(option => (
        <button key={option.value} type="button" aria-pressed={!on && option.value === value} onClick={() => { if (on) own.leave(); onChange(option.value) }} className={VIEW}>
          {option.label}
          {option.count !== undefined && <span className="ltm-table-view-count font-normal tabular-nums text-muted-foreground">{option.count.toLocaleString()}</span>}
        </button>
      ))}
      {kept.map(one => (
        <button key={one.id} type="button" aria-pressed={one === on} aria-haspopup="menu" onClick={() => own.open(one)} onContextMenu={openMenu(one.id)} {...hold} className={VIEW}>{one.name}</button>
      ))}
      {menu && (
        <ContextMenuBlock
          position={menu.at}
          onClose={closeMenu}
          entries={[
            { key: 'rename', label: 'Rename…', onClick: () => setRenaming({ id: menu.id, anchor: menu.anchor }) },
            { key: 'update', label: 'Change to what shows now', disabled: on?.id === menu.id, onClick: () => own.update(menu.id) },
            { key: 'line', kind: 'separator' },
            { key: 'remove', label: 'Remove view', destructive: true, onClick: () => own.remove(menu.id) },
          ]}
        />
      )}
      {renaming && renamed && <DataTableViewNameBlock anchor={renaming.anchor} name={renamed.name} action="Rename" onName={name => own.rename(renamed.id, name)} onClose={() => setRenaming(null)} />}
    </div>
  )
}
