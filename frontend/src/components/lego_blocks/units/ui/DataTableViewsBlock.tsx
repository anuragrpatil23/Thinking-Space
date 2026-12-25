import { HoldActionsBlock } from '@/components/lego_blocks/units/ui/HoldActionsBlock'
import { Fragment, useCallback, useState, type MouseEvent } from 'react'
import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import type { TableCountsBlock } from '@/components/lego_blocks/hooks/units/useTableCountsBlock'
import type { useTableKeptViewsBlock } from '@/components/lego_blocks/hooks/units/useTableKeptViewsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { DataTableViewNameBlock } from '@/components/lego_blocks/units/ui/DataTableViewNameBlock'
import type { DataTableViewsBlock as Views } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

/** A choice on the bar over the table: the shared button, bare as an icon is, with a wash under what is chosen, as under the look at its other end. */
const VIEW = 'w-auto px-2.5 text-body font-normal aria-pressed:bg-foreground/[0.06] aria-pressed:font-medium aria-pressed:text-foreground [@media(pointer:coarse)]:min-h-0 [@media(pointer:coarse)]:min-w-0'

export type TableKeptViewsBlock = Pick<ReturnType<typeof useTableKeptViewsBlock>, 'kept' | 'on' | 'open' | 'leave' | 'rename' | 'update' | 'remove'>

/** What one was asked to count is never hidden for want of room, as the page's own counts are: the row of them slides. */
const Count = ({ of, isOwn = false }: { of?: number; isOwn?: boolean }) => (of === undefined ? null : <>{' '}<span className={cn('font-semibold tabular-nums text-foreground', !isOwn && 'ltm-table-view-count')}>{of.toLocaleString()}</span></>)

/**
 * Which rows a table shows, in the bar over its left corner: the page's own views as a switch, for one of them always
 * holds and none is a filter; then those the person kept, each with how many rows it has now, then the values of one
 * column with theirs.
 */
export function DataTableViewsBlock({ views, own, counts }: { views?: Omit<Views, 'rowsOf'>; own: TableKeptViewsBlock; counts: TableCountsBlock }) {
  const { kept, on } = own
  const hold = useHoldForMenuBlock()
  const [menu, setMenu] = useState<{ id: string; anchor: Element; at: { x: number; y: number } } | null>(null)
  const [hiding, setHiding] = useState<{ x: number; y: number } | null>(null)
  const closeHiding = useCallback(() => setHiding(null), [])
  const [renaming, setRenaming] = useState<{ id: string; anchor: Element } | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  // A page with no views of its own has all its rows to go back to.
  const { label, value, options, onChange } = views ?? { label: 'Views', value: 'all', options: kept.length > 0 ? [{ value: 'all', label: 'All', count: counts.total }] : [], onChange: () => {} }
  const openMenu = (id: string) => (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    const box = event.currentTarget.getBoundingClientRect()
    // From the keyboard there is no pointer to open at.
    setMenu({ id, anchor: event.currentTarget, at: event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: box.left, y: box.bottom } })
  }
  const hasSwitch = Boolean(views) && options.length > 1
  const choose = (next: string) => { if (on) own.leave(); onChange(next) }
  const renamed = kept.find(one => one.id === renaming?.id)
  return (
    <div {...(hasSwitch ? {} : { role: 'group', 'aria-label': label })} className="ltm-table-views flex min-w-0 items-center gap-0.5 overflow-x-auto">
      {hasSwitch ? (
        <WorkspaceSegmentedBlock ariaLabel={label} value={on ? '' : value} onChange={choose} options={options} className="mr-1" />
      ) : options.map(option => (
        <Button key={option.value} type="button" square size="sm" aria-pressed={!on && option.value === value} onClick={() => choose(option.value)} className={VIEW}>
          {option.label}
          <Count of={option.count} />
        </Button>
      ))}
      {kept.map(one => (
        <Fragment key={one.id}><Button type="button" square size="sm" aria-pressed={one === on} aria-haspopup="menu" onClick={() => own.open(one)} onContextMenu={openMenu(one.id)} {...hold} className={VIEW}>{one.name}<Count of={counts.ofKept.get(one.id)} isOwn /></Button><HoldActionsBlock of={one.name} on={me => me.previousElementSibling} /></Fragment>
      ))}
      {counts.values.length > 0 && (options.length > 0 || kept.length > 0) && <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />}
      {counts.values.map(({ value: one, label: name, count, on: isOn }) => (
        <Fragment key={`#${one}`}><Button type="button" square size="sm" aria-pressed={isOn} aria-haspopup="menu" onClick={() => counts.pick(one, isOn)} onContextMenu={(event) => { event.preventDefault(); const box = event.currentTarget.getBoundingClientRect(); setHiding(event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: box.left, y: box.bottom }) }} {...hold} className={VIEW}>{name}<Count of={count} isOwn /></Button><HoldActionsBlock of={String(name)} on={me => me.previousElementSibling} /></Fragment>
      ))}
      {hiding && <ContextMenuBlock position={hiding} onClose={closeHiding} entries={[{ key: 'hide', label: 'Hide counts', onClick: counts.hide }]} />}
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
