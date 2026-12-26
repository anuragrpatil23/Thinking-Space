import type { ReactNode } from 'react'
import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import { DataTableCardBlock } from '@/components/lego_blocks/units/ui/DataTableCardsBlock'
import { DataTableGroupRowBlock } from '@/components/lego_blocks/units/ui/DataTableGroupRowBlock'
import { DataTableRowBlock } from '@/components/lego_blocks/units/ui/DataTableRowBlock'
import { tableGroupMadeOfBlock } from '@/components/lego_blocks/units/tableMadeOfBlock'
import { cn } from '@/lib/utils'

/** Holds the place of the rows that are not drawn, above or below those on screen. */
const StandIn = ({ side, height, width }: { side: 'above' | 'below'; height: number; width: number }) => (
  <tr aria-hidden data-stand-in={side} style={{ height }}><td colSpan={width} className="p-0" /></tr>
)

/** The lines of the shared table that are on screen: a group's own line, a row, or a phone's card. Its children are the lines under them. */
export function DataTableBodyBlock<T>({ table, children }: { table: DataTableNowBlock<T>; children?: ReactNode }) {
  const { asked, refs, columns, view, grouping, menus, shown, widths, spec, opened } = table
  const { rowActions, selectedKey, inText } = asked
  const { isCards, hasCells } = columns
  const { lines, windowed } = shown
  const hold = useHoldForMenuBlock()
  const width = columns.cellCount
  const lineOf = (line: number) => {
    const drawn = lines.at(line)!
    if (drawn.kind === 'group') {
      const { id } = drawn.group
      return <DataTableGroupRowBlock key={`group:${id}`} group={drawn.group} open={drawn.open} count={drawn.count} columns={columns.shown} hasActions={Boolean(rowActions)} isBand={grouping.isOwn && asked.groupStyle === 'band'} padX={spec.padX} isCard={isCards} opens={column => tableGroupMadeOfBlock(table, drawn.group, column) !== null} onMadeOf={(column, anchor) => menus.showCard({ group: id, column: column.key }, anchor)} onToggle={grouping.folds ? () => { shown.foldGroup(id); if (grouping.isOwn) asked.onGroupFold?.(id, !drawn.open) } : undefined} />
    }
    const { row, key, depth, folds, open } = drawn.item
    const place = { row, rowId: key, depth, folds, open, line, position: drawn.position, isPicked: (selectedKey ?? opened) === key, isLeading: view.sight?.leading.has(key) ?? false }
    if (isCards) return <DataTableCardBlock key={key} spec={spec.card} {...place} />
    return <DataTableRowBlock key={key} spec={spec.row} {...place} from={widths.drawn?.from ?? 0} to={widths.drawn?.to ?? columns.shown.length} />
  }
  return (
    <tbody ref={refs.body} className={cn(hasCells && !inText && 'select-none')} {...(asked.rowMenu || hasCells || isCards ? hold : undefined)}>
      {windowed.above > 0 && <StandIn side="above" height={windowed.above} width={width} />}
      {Array.from({ length: windowed.end - windowed.start }, (_, at) => lineOf(windowed.start + at))}
      {windowed.below > 0 && <StandIn side="below" height={windowed.below} width={width} />}
      {children}
    </tbody>
  )
}
