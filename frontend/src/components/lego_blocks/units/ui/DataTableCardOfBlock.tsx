import { useRef } from 'react'
import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import { tableGroupMadeOfBlock, tableRowStepBlock } from '@/components/lego_blocks/units/tableMadeOfBlock'
import { MadeOfCardBlock } from '@/components/lego_blocks/units/ui/MadeOfCardBlock'
import type { MadeOfStepBlock } from '@/services/lego_blocks/units/madeOfBlock'

/** What a figure is made of, asked for by its cell's menu: its rows, then the rest of its row. It is the row's or the group's as it is now. */
function FigureCard<T>({ table }: { table: DataTableNowBlock<T> }) {
  const { shown, columns, menus } = table
  const { of, anchor } = menus.card!
  // A row that a filter took away meanwhile is still what is being read.
  const last = useRef<{ of: typeof of; root: () => MadeOfStepBlock } | null>(null)
  const find = (): (() => MadeOfStepBlock) | null => {
    for (let at = 0; at < shown.lines.count; at += 1) {
      const line = shown.lines.at(at)
      if ('row' in of && line?.kind === 'row' && line.item.key === of.row) {
        const { row, folds } = line.item
        return () => tableRowStepBlock(table, row, of.column, table.selection.canOpen(row, folds) ? () => table.selection.openLine(at) : undefined)
      }
      if ('group' in of && line?.kind === 'group' && line.group.id === of.group) {
        const column = columns.all.find(one => one.key === of.column)
        return column ? tableGroupMadeOfBlock(table, line.group, column) : null
      }
    }
    return null
  }
  const root = find() ?? (last.current?.of === of ? last.current.root : null)
  if (!root) return null
  last.current = { of, root }
  return <MadeOfCardBlock root={root} of={JSON.stringify(of)} anchor={{ current: anchor }} opensIn={table.asked.madeOfIn} onClose={menus.closeCard} />
}

/** The whole of one row beside it (Space); the arrow keys take it along. */
function Look<T>({ table }: { table: DataTableNowBlock<T> }) {
  const { shown, selection } = table
  const { look, closeLook } = selection
  const line = look && shown.lines.at(look.line)
  if (line?.kind !== 'row') return null
  const { row, key, folds } = line.item
  return <MadeOfCardBlock isLook root={() => tableRowStepBlock(table, row, undefined, selection.canOpen(row, folds) ? () => selection.openLine(look!.line) : undefined)} of={key} anchor={look!.anchor} onClose={closeLook} />
}

/** The cards beside the rows of the shared table. */
export function DataTableCardOfBlock<T>({ table }: { table: DataTableNowBlock<T> }) {
  return <>{table.menus.card && <FigureCard table={table} />}<Look table={table} /></>
}
