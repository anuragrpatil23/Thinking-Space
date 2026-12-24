import { useCallback, useState, type MouseEvent } from 'react'
import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import type { useTableKeptViewsBlock } from '@/components/lego_blocks/hooks/units/useTableKeptViewsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { DataTableViewNameBlock } from '@/components/lego_blocks/units/ui/DataTableViewNameBlock'
import type { DataTableViewsBlock as Views } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'

/** A choice on the bar over the table: the shared button, bare as an icon is, with a wash under what is chosen, as under the look at its other end. */
const VIEW = 'w-auto px-2.5 text-body font-normal aria-pressed:bg-foreground/[0.06] aria-pressed:font-medium aria-pressed:text-foreground [@media(pointer:coarse)]:min-h-0 [@media(pointer:coarse)]:min-w-0'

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
        <Button key={option.value} type="button" square size="sm" aria-pressed={!on && option.value === value} onClick={() => { if (on) own.leave(); onChange(option.value) }} className={VIEW}>
          {option.label}
          {option.count !== undefined && <span className="ltm-table-view-count font-normal tabular-nums text-muted-foreground">{option.count.toLocaleString()}</span>}
        </Button>
      ))}
      {kept.map(one => (
        <Button key={one.id} type="button" square size="sm" aria-pressed={one === on} aria-haspopup="menu" onClick={() => own.open(one)} onContextMenu={openMenu(one.id)} {...hold} className={VIEW}>{one.name}</Button>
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
