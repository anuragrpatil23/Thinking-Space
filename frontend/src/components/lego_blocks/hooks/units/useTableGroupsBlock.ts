import { useMemo } from 'react'
import type { useTableViewBlock } from '@/components/lego_blocks/hooks/units/useTableViewBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import type { DataTableColumnBlock, DataTableGroupBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import type { TableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import { tableFilterWordsBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import { tableGroupChoicesBlock, tableGroupingBlock } from '@/services/lego_blocks/units/tableGroupingBlock'
import { isTableMoneyBlock, sumTableValuesBlock, tableColumnNameBlock, type TableColumnReadBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/** What the page divides its table by. */
export interface TableOwnGroupsBlock<T> {
  groups?: DataTableGroupBlock[] | ((rows: T[]) => DataTableGroupBlock[])
  groupOf?: (row: T) => string
  groupName?: string
  groupSorts?: string[]
  folds: boolean
  startsOpen?: (id: string) => boolean
}

/**
 * What the shared table is divided by: what it came with, a column the person
 * chose, or nothing. Divided by a column, every row stands in its own group, so
 * rows under rows are one list then; the sums are those of the columns that say
 * how a total is written (`formatValue`).
 */
export function useTableGroupsBlock<T>({ view, columns, readOf, sort, own, choice, isTree, isTotalRow, countsTotalRows }: {
  view: ReturnType<typeof useTableViewBlock<T>>
  columns: ReadonlyArray<DataTableColumnBlock<T>>
  readOf: ReadonlyMap<string, TableColumnReadBlock<T>>
  sort: TableSortBlock | null
  own: TableOwnGroupsBlock<T>
  /** As kept in the layout; none given is what the table came with. */
  choice: string | undefined
  isTree: boolean
  isTotalRow?: (row: T) => boolean
  countsTotalRows: boolean
}) {
  const { all, matched, sorted, inOrder, filterColumns } = view
  const groupColumns = useMemo(() => filterColumns.flatMap((filter) => {
    const column = columns.find(entry => entry.key === filter.key)
    return column ? [{ key: filter.key, name: column.filterBy ?? tableColumnNameBlock(column), valueOf: filter.filterValue, say: tableFilterWordsBlock(column, readOf.get(filter.key)?.kind) }] : []
  }), [filterColumns, columns, readOf])
  const choices = useMemo(() => tableGroupChoicesBlock(all, groupColumns), [all, groupColumns])
  const grouping = useMemo(() => (choice ? tableGroupingBlock(choice, groupColumns) : null), [choice, groupColumns])

  const hasOwn = Boolean(own.groups && own.groupOf)
  // A column that is gone leaves the table as it came.
  const isOwn = hasOwn && (choice === undefined || (choice !== '' && !grouping))
  // Sorted by a column its groups say nothing about, the table is one list.
  const isOwnShown = isOwn && !(sort && own.groupSorts && !own.groupSorts.includes(sort.key))
  const flat = useMemo(() => (!grouping || !isTree ? null : inOrder(isTotalRow && !countsTotalRows ? matched.filter(row => !isTotalRow(row)) : matched)), [grouping, isTree, matched, inOrder, isTotalRow, countsTotalRows])
  const rows = flat ?? sorted

  const { groups: ownGroups } = own
  const groups = useMemo((): DataTableGroupBlock[] | undefined => {
    if (!grouping) return !isOwnShown ? undefined : typeof ownGroups === 'function' ? ownGroups(matched) : ownGroups
    const amounts = columns.filter(column => column.formatValue && readOf.get(column.key)?.kind === 'number')
    return grouping.groupsOf(rows).map(({ id, label, rows: members }) => {
      const added = isTotalRow ? members.filter(row => !isTotalRow(row)) : members
      const totals = Object.fromEntries(amounts.flatMap((column) => {
        const sum = sumTableValuesBlock(added.map(row => readOf.get(column.key)!.stored!(row)), isTableMoneyBlock(column.formatValue))
        return sum ? [[column.key, column.formatValue!(sum.total)]] : []
      }))
      return { id, label, totals }
    })
  }, [grouping, isOwnShown, ownGroups, matched, rows, columns, readOf, isTotalRow])

  const ownName = own.groupName ?? 'Page groups'
  const now = grouping ? choices.find(one => one.choice === choice)?.name ?? groupColumns.find(column => column.key === grouping.key)?.name : isOwnShown ? own.groupName : undefined
  return {
    rows,
    /** The rows under rows stand in a list of their own now. */
    isFlat: flat !== null,
    groups,
    groupOf: grouping?.groupOf ?? own.groupOf,
    /** Sorted by what they are divided by, the groups come in the rows' order; else in their own. */
    followsRows: grouping ? sort?.key === grouping.key : Boolean(sort && own.groupSorts),
    folds: grouping ? true : own.folds,
    startsOpen: grouping ? undefined : own.startsOpen,
    isOwn: isOwnShown,
    hasOwn,
    /** What it is divided by, in words; none while it is one list. */
    now,
    /** The column it is divided by, where the person chose one. */
    by: grouping?.key,
    hasChoices: hasOwn || choices.length > 0,
    /** The menu: nothing, what the table came with, then the columns. */
    entries: (pick: (choice: string | undefined) => void): ContextMenuEntryBlock[] => [
      { key: '#none', label: 'None', checked: !groups, onClick: () => pick(hasOwn ? '' : undefined) },
      ...(hasOwn ? [{ key: '#own', label: ownName, checked: isOwnShown, onClick: () => pick(undefined) }] : []),
      ...choices.map(({ choice: one, name }) => ({ key: one, label: name, checked: Boolean(grouping) && one === choice, onClick: () => pick(one) })),
    ],
  }
}
