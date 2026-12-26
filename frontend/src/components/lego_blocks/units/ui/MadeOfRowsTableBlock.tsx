import { useMemo } from 'react'
import { DataTableBlock, TableNameCellBlock, type DataTableColumnBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
import { madeOfGroupsBlock, madeOfWordsBlock, type MadeOfBlock, type MadeOfRowBlock } from '@/services/lego_blocks/units/madeOfBlock'
import { formatTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'

/** What makes a figure up, as the shared table: to sort, filter, search, add up and hand on. The rows of a group's sum have the columns of the table it stands in. */
export default function MadeOfRowsTableBlock({ made, onRow }: { made: MadeOfBlock; onRow: (row: MadeOfRowBlock) => (() => void) | undefined }) {
  const { format, rows, like } = made
  const hasDays = rows.some(row => row.day)
  const columns = useMemo((): Array<DataTableColumnBlock<MadeOfRowBlock>> => [
    ...(hasDays ? [{ key: 'day', header: 'Day', cell: (row: MadeOfRowBlock) => formatTabDayBlock(row.day), value: (row: MadeOfRowBlock) => row.day ?? null }] : []),
    { key: 'label', header: 'What', cell: row => <TableNameCellBlock name={row.label} under={row.detail} />, value: row => row.label },
    { key: 'amount', header: 'Amount', align: 'right', sortFirst: 'desc', formatValue: amount => madeOfWordsBlock({ format }, amount) },
  ], [hasDays, format])
  if (like) {
    const byId = new Map(rows.map(row => [row.id, row]))
    const pressOf = (row: unknown) => { const one = byId.get(like.rowKey(row)); return one && onRow(one) }
    return <DataTableBlock rows={like.rows} columns={like.columns} rowKey={like.rowKey} layoutId={false} exportName={made.title} rowOpens={row => Boolean(pressOf(row))} onRowClick={row => pressOf(row)?.()} />
  }
  const heads = rows.some(row => row.group)
    ? madeOfGroupsBlock(rows).map(({ name, sum }) => ({ id: name, label: name || 'Other', totals: made.addsUp === false ? undefined : { amount: madeOfWordsBlock(made, sum) } }))
    : undefined
  return <DataTableBlock rows={rows} columns={columns} rowKey={row => row.id} opensFrom="label" groups={heads} groupOf={heads && (row => row.group ?? '')} groupName="Head" layoutId={false} exportName={made.title} rowOpens={row => Boolean(onRow(row))} onRowClick={row => onRow(row)?.()} />
}
