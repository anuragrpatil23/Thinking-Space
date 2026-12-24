import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { DataTableFilterMenuBlock } from '@/components/lego_blocks/units/ui/DataTableFilterMenuBlock'
import DataTableHeadingMenuBlock, { DataTableColumnsMenuBlock, type TableColumnPlaceBlock } from '@/components/lego_blocks/units/ui/DataTableHeadingMenuBlock'
import { DataTableViewNameBlock } from '@/components/lego_blocks/units/ui/DataTableViewNameBlock'
import { moveTableColumnBlock, TABLE_COLUMN_MIN_WIDTH_BLOCK } from '@/services/lego_blocks/units/tableLayoutBlock'
import { tableColumnNameBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/** What the Group menu offers: what to divide by, folding all of it, and keeping how the table stands as a view. */
function groupEntries<T>({ asked, columns, sortedColumn, grouping, grouped, shown, hasTools, kept, menus }: DataTableNowBlock<T>): ContextMenuEntryBlock[] {
  const pick = (choice: string | undefined) => {
    // What the table came with may only stand in the order it came in.
    const isLost = choice === undefined && sortedColumn && asked.groupSorts && !asked.groupSorts.includes(sortedColumn.key)
    columns.change(isLost ? { group: choice, sort: undefined } : { group: choice })
  }
  const { open } = menus
  return [
    ...grouping.entries(pick),
    ...(grouped && grouping.folds ? [
      { key: '#line', kind: 'separator' as const },
      { key: '#fold', label: 'Fold all', onClick: () => shown.foldGroups(false) },
      { key: '#unfold', label: 'Unfold all', onClick: () => shown.foldGroups(true) },
    ] : []),
    ...(hasTools && kept.canKeep && open ? [
      { key: '#line-keep', kind: 'separator' as const },
      { key: '#keep', label: 'Keep as a view…', onClick: () => menus.show('name', open.anchor) },
    ] : []),
  ]
}

/** As far as one press widens or narrows a column. */
const WIDTH_STEP = 20

/** What a drag on a heading does, one step at a time. */
function placeOf<T>({ columns, widths, refs }: DataTableNowBlock<T>, key: string): TableColumnPlaceBlock | undefined {
  const { shown, fixed, all, change, layout } = columns
  if (!widths.widen) return undefined
  const { widen } = widths
  const index = shown.findIndex(column => column.key === key)
  const moveTo = (before: string | null) => () => change({ order: moveTableColumnBlock(all.map(column => column.key), key, before) })
  const width = layout.widths?.[key] ?? refs.heads.current[index]?.offsetWidth ?? TABLE_COLUMN_MIN_WIDTH_BLOCK
  const widenTo = (next: number) => () => {
    const widening = widen(index)
    widening.to(Math.max(TABLE_COLUMN_MIN_WIDTH_BLOCK, next))
    widening.end()
  }
  return {
    at: index + 1,
    of: shown.length,
    toLeft: index > fixed ? moveTo(shown[index - 1].key) : undefined,
    toRight: index >= fixed && index < shown.length - 1 ? moveTo(shown[index + 2]?.key ?? null) : undefined,
    width,
    narrower: width > TABLE_COLUMN_MIN_WIDTH_BLOCK ? widenTo(width - WIDTH_STEP) : undefined,
    wider: widenTo(width + WIDTH_STEP),
  }
}

/** The menu that is open over the shared table: a heading's, or one of the bar's. */
export function DataTableMenusBlock<T>({ table }: { table: DataTableNowBlock<T> }) {
  const { asked, columns, kept, counts, chart, readOf, grouping, menus, filters } = table
  const { layout, change, sort, setSort, canArrange, fixed, hidden, isPhone, isCards } = columns
  const { open } = menus
  if (!open) return null
  const { kind, key, anchor } = open

  if (kind === 'heading') {
    const column = columns.shown.find(one => one.key === key)
    if (!column) return null
    const part = filters.partOf(key)
    const canChart = chart.canChart && (chart.fields.some(field => field.key === key) || chart.measures.some(measure => measure.key === key))
    return (
      <DataTableHeadingMenuBlock
        title={tableColumnNameBlock(column)}
        kind={readOf.get(key)?.kind ?? 'text'}
        anchor={anchor}
        filter={part.choices || part.onRange ? part : undefined}
        direction={sort?.key === key ? sort.direction : null}
        onSort={asked.sortable && column.sortValue !== false ? direction => setSort(direction && { key, direction }) : undefined}
        onChart={canChart ? () => chart.open({ keys: [key] }) : undefined}
        counts={counts.toggleOf(key)}
        place={placeOf(table, key)}
        onHide={canArrange && columns.shown.indexOf(column) >= fixed ? () => change({ hidden: [...hidden, key] }) : undefined}
        onColumns={canArrange && asked.columns.length > 1 ? () => menus.show('columns', anchor) : undefined}
        onClose={menus.close}
        asSheet={isPhone}
      />
    )
  }
  if (kind === 'filter') {
    return (
      <DataTableFilterMenuBlock
        anchor={anchor}
        columns={columns.all.filter(column => filters.filterableKeys.has(column.key)).map(column => ({ key: column.key, name: filters.nameOf(column), said: filters.said.find(one => one.key === column.key)?.words }))}
        page={key}
        onPage={page => menus.show('filter', anchor, page)}
        part={filters.partOf(key)}
        // Cards have no headings to press.
        sorts={isCards && asked.sortable ? columns.shown.filter(column => column.sortValue !== false).map(column => ({ key: column.key, name: tableColumnNameBlock(column), kind: readOf.get(column.key)?.kind ?? 'text', first: column.sortFirst ?? 'asc' })) : undefined}
        sort={sort}
        onSort={setSort}
        groups={isCards && grouping.hasChoices ? groupEntries(table) : undefined}
        group={grouping.now}
        onClose={menus.closePicked}
        asSheet={isPhone}
      />
    )
  }
  if (kind === 'group') return <ContextMenuBlock entries={groupEntries(table)} position={menus.anchor} align="end" onClose={menus.closePicked} />
  if (kind === 'name') return <DataTableViewNameBlock anchor={anchor} name={filters.said.map(one => one.words).join(', ').slice(0, 40) || grouping.now || ''} action="Keep" onName={kept.keep} onClose={menus.close} />
  const isChanged = layout.order || layout.hidden || layout.widths || layout.sort !== undefined || layout.group !== undefined
  return (
    <DataTableColumnsMenuBlock
      anchor={anchor}
      columns={columns.all.slice(fixed).map(column => ({ key: column.key, name: tableColumnNameBlock(column) }))}
      hidden={hidden}
      onToggle={(one, isShown) => change({ hidden: isShown ? hidden.filter(entry => entry !== one) : [...hidden, one] })}
      onReset={isChanged ? () => change({ order: undefined, hidden: undefined, widths: undefined, sort: undefined, group: undefined }) : undefined}
      onClose={menus.close}
    />
  )
}
