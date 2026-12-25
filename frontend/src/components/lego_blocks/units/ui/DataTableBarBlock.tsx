import { ChartNoAxesColumn, Rows3 } from 'lucide-react'
import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import { DataTableExtrasBlock, DataTableExtraTabsBlock, tableExtraToneBlock } from '@/components/lego_blocks/units/ui/DataTableExtrasBlock'
import { DataTableSumBlock } from '@/components/lego_blocks/units/ui/DataTableSumBlock'
import { DataTableToolsBlock } from '@/components/lego_blocks/units/ui/DataTableToolsBlock'

function RowsSaid<T>({ table: { asked, view, isNarrowed, rowTotal } }: { table: DataTableNowBlock<T> }) {
  const left = asked.countsTopRows ? view.shown : asked.countsTotalRows ? view.matched : view.counted
  return <><b className="font-semibold text-foreground">{(isNarrowed ? left.length : rowTotal).toLocaleString()}</b>{isNarrowed && ` of ${rowTotal.toLocaleString()}`}<span className="ltm-table-count-word"> {asked.rowWord ?? 'rows'}</span></>
}

/** How many rows the shared table shows, of how many: "12 of 40 plants". */
export function DataTableCountBlock<T>({ table }: { table: DataTableNowBlock<T> }) {
  return <span className="ltm-table-rows tabular-nums"><RowsSaid table={table} /></span>
}

/** The tabs over the shared table's card (DataTableToolsBlock), with what this table has for them. */
export function DataTableBarBlock<T>({ table }: { table: DataTableNowBlock<T> }) {
  const { asked, refs, columns, view, kept, counts, chart, ownLook, isAway, grouping, selection, menus, filters, extras, finding, hasTools, hasFilter, hasTab, menu } = table
  const { views, looks } = asked
  const canChart = chart.isChart || (hasTools && chart.canChart)
  const lookChoices = [{ key: 'table', label: 'Table', icon: Rows3 }, ...(looks ?? []), ...(canChart ? [{ key: 'chart', label: 'Chart', icon: ChartNoAxesColumn }] : [])]
  /** Only the table and its chart turn into one another; the page's own looks change at once. */
  const showAs = (key: string) => {
    if (key === 'chart') { view.setPicked(null); chart.open(ownLook && { keys: [], atOnce: true }); return }
    columns.change({ look: key === 'table' ? undefined : key })
    chart.close(key !== 'table' || Boolean(ownLook))
  }
  return (
    <DataTableToolsBlock
      count={hasTab && columns.hasCells && !isAway
        ? <DataTableSumBlock store={selection.store} frame={refs.frame} sumOf={selection.sumOf} said={selection.said}><RowsSaid table={table} /></DataTableSumBlock>
        : <DataTableCountBlock table={table} />}
      find={view.words}
      onFind={hasTools || view.words ? view.setWords : undefined}
      isFinding={finding.isOpen || view.words !== ''}
      onFinding={finding.set}
      columns={{ shown: columns.all.filter(column => !columns.hidden.includes(column.key)).length, all: asked.columns.length }}
      onColumns={hasTools && columns.canArrange && asked.columns.length > 1 ? anchor => menus.press('columns', anchor) : undefined}
      isColumnsOpen={menus.open?.kind === 'columns'}
      filters={filters.said.length}
      onFilter={hasFilter ? anchor => menus.press('filter', anchor) : undefined}
      isFilterOpen={menus.open?.kind === 'filter'}
      group={grouping.now}
      onGroup={hasTools && !columns.isCards && asked.headings && grouping.hasChoices ? anchor => menus.press('group', anchor) : undefined}
      isGroupOpen={menus.open?.kind === 'group'}
      looks={lookChoices.length > 1 && (hasTools || isAway) ? lookChoices : undefined}
      look={chart.isChart ? 'chart' : ownLook?.key ?? 'table'}
      onLook={showAs}
      isBare={asked.bare}
      views={views && { ...views, onChange: (value) => { view.setPicked(null); chart.allRows(); views.onChange(value) } }}
      kept={kept}
      counts={counts}
      action={asked.action}
      start={asked.barStart}
      middle={extras.all.length > 0 ? { tabs: <DataTableExtraTabsBlock table={table} />, card: <DataTableExtrasBlock table={table} />, isOpen: Boolean(extras.open), toneClass: tableExtraToneBlock(extras), onKeyDown: extras.onKeyDown } : undefined}
      fills={asked.maxHeight === 'fill'}
      isPhone={columns.isPhone}
      menu={menu.length > 0 ? menu : undefined}
    />
  )
}
