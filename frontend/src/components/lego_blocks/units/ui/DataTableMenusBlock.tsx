import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { DataTableFilterMenuBlock } from '@/components/lego_blocks/units/ui/DataTableFilterMenuBlock'
import DataTableHeadingMenuBlock, { DataTableColumnsMenuBlock, type TableColumnPinBlock, type TableColumnPlaceBlock } from '@/components/lego_blocks/units/ui/DataTableHeadingMenuBlock'
import { DataTableViewNameBlock } from '@/components/lego_blocks/units/ui/DataTableViewNameBlock'
import { pinnedColumnLeftsBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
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
  const { shown, all, change, layout, pinned } = columns
  const fixed = columns.fixed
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
    toLeft: index > fixed && index !== pinned ? moveTo(shown[index - 1].key) : undefined,
    toRight: index >= fixed && index < shown.length - 1 && index !== pinned - 1 ? moveTo(shown[index + 2]?.key ?? null) : undefined,
    width,
    narrower: width > TABLE_COLUMN_MIN_WIDTH_BLOCK ? widenTo(width - WIDTH_STEP) : undefined,
    wider: widenTo(width + WIDTH_STEP),
  }
}

/** Keeping a column in view at the left while the rest scrolls, or letting go of it. Not for a table that has no need to scroll. */
function pinOf<T>({ columns, refs }: DataTableNowBlock<T>, key: string): TableColumnPinBlock | undefined {
  const { shown, fixed, pinned, canArrange, change, layout } = columns
  const own = layout.pinned ?? []
  const index = shown.findIndex(column => column.key === key)
  const box = refs.box.current
  if (!canArrange || !box || index < fixed) return undefined
  if (own.includes(key)) return { isOn: true, toggle: () => change({ pinned: own.filter(one => one !== key) }) }
  if (box.scrollWidth <= box.clientWidth) return undefined
  const widthOf = (at: number) => refs.heads.current[at]?.offsetWidth ?? 0
  const widths = [...shown.slice(0, Math.max(fixed, pinned)).map((_, at) => widthOf(at)), widthOf(index)]
  const hasRoom = pinnedColumnLeftsBlock(widths, box.clientWidth, true).length === widths.length
  return { isOn: false, toggle: hasRoom ? () => change({ pinned: [...own, key] }) : undefined }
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
        pin={pinOf(table, key)}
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
  const isChanged = layout.order || layout.hidden || layout.pinned || layout.widths || layout.sort !== undefined || layout.group !== undefined
  return (
    <DataTableColumnsMenuBlock
      anchor={anchor}
      columns={columns.all.slice(fixed).map(column => ({ key: column.key, name: tableColumnNameBlock(column) }))}
      hidden={hidden}
      onToggle={(one, isShown) => change({ hidden: isShown ? hidden.filter(entry => entry !== one) : [...hidden, one] })}
      onReset={isChanged ? () => change({ order: undefined, hidden: undefined, pinned: undefined, widths: undefined, sort: undefined, group: undefined }) : undefined}
      onClose={menus.close}
    />
  )
}
