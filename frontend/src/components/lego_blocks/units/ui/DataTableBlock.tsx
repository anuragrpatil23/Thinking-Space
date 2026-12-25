import { lazy, Suspense, type CSSProperties, type KeyboardEvent } from 'react'
import { TABLE_PICKED_BLOCK, useDataTableBlock, type DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import { DataTableBarBlock, DataTableCountBlock } from '@/components/lego_blocks/units/ui/DataTableBarBlock'
import { DataTableBoxBlock } from '@/components/lego_blocks/units/ui/DataTableBoxBlock'
import { DataTableCellMenuBlock } from '@/components/lego_blocks/units/ui/DataTableCellMenuBlock'
import type DataTableChart from '@/components/lego_blocks/units/ui/DataTableChartBlock'
import { DataTableExtrasBlock } from '@/components/lego_blocks/units/ui/DataTableExtrasBlock'
import { DataTableFiltersOnBlock } from '@/components/lego_blocks/units/ui/DataTableFiltersOnBlock'
import { DataTableMenusBlock } from '@/components/lego_blocks/units/ui/DataTableMenusBlock'
import { DataTableSumBlock } from '@/components/lego_blocks/units/ui/DataTableSumBlock'
import { DataTableLookBlock } from '@/components/lego_blocks/units/ui/DataTableToolsBlock'
import type { DataTableColumnBlock, DataTableEditBlock, DataTableExtraBlock, DataTableGroupBlock, DataTablePropsBlock, DataTableRowPlaceBlock, DataTableRowToneBlock, DataTableSideBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { tableColumnNameBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { cn } from '@/lib/utils'

const DataTableChartBlock = lazy(() => import('@/components/lego_blocks/units/ui/DataTableChartBlock')) as unknown as typeof DataTableChart

export type { DataTableColumnBlock, DataTableEditBlock, DataTableExtraBlock, DataTableGroupBlock, DataTableRowPlaceBlock, DataTableRowToneBlock, DataTableSideBlock }
export { TableCellBlock, TableNameCellBlock, TableTreeCellBlock } from '@/components/lego_blocks/units/ui/DataTableNameCellBlock'

/** What stands in place of the rows: the page's own look at them, or their chart. */
function InPlaceOfRows<T>({ table }: { table: DataTableNowBlock<T> }) {
  const { asked, columns, view, chart, chartWord, ownLook, noneSaid } = table
  if (ownLook) return view.matched.length > 0 ? ownLook.draw(asked.childrenOf ? view.matched : view.sorted) : <p className="px-3.5 py-6 text-body text-muted-foreground">{noneSaid}</p>
  if (!chart.isChart || !chart.choice) return null
  return (
    <Suspense fallback={<div className="h-[520px]" />}>
      <DataTableChartBlock
        rows={chart.rows}
        rowWord={chartWord}
        isPicked={chart.isPicked}
        totals={chart.isPicked ? 0 : view.matched.length - view.counted.length}
        onAllRows={chart.allRows}
        fields={chart.fields}
        measures={chart.measures}
        choice={chart.choice}
        onChoice={chart.setChoice}
        onShowRows={(some, label) => { columns.change({ look: undefined }); view.setPicked({ label, keys: new Set(some.map(asked.rowKey)) }); chart.close() }}
      />
    </Suspense>
  )
}

/** The lines under the rows: that none are left, or how many more there are. */
function LastLines<T>({ table: { columns, shown, isNarrowed, noneSaid } }: { table: DataTableNowBlock<T> }) {
  const { count, more } = shown
  return (
    <>
      {count === 0 && isNarrowed && (
        <tr data-not-text="" className="border-t border-border/70"><td colSpan={columns.cellCount} className="px-3.5 py-6 text-body text-muted-foreground">{noneSaid}</td></tr>
      )}
      {more && (
        <tr className="border-t border-border/70">
          <td colSpan={columns.cellCount} className="py-2.5">
            <button type="button" onClick={more.onPress} className="sticky left-0 px-3.5 text-body font-medium text-muted-foreground hover:text-foreground">
              {more.isOpen ? 'Show fewer' : `Show ${more.count} more`}
            </button>
          </td>
        </tr>
      )}
    </>
  )
}

/** The whole of one row in a small window beside it (Space). */
function QuickLook<T>({ table: { columns, shown, selection } }: { table: DataTableNowBlock<T> }) {
  const { look, closeLook } = selection
  const line = look && shown.lines.at(look.line)
  if (line?.kind !== 'row') return null
  const { row, folds } = line.item
  return <DataTableLookBlock row={row} columns={columns.all} nameOf={tableColumnNameBlock} anchor={look!.anchor} onOpen={selection.canOpen(row, folds) ? () => { closeLook(); selection.openLine(look!.line) } : undefined} onClose={closeLook} />
}

/**
 * The table for anything with more than three things to compare across rows.
 * A heading's words sort; its arrow filters and hides. The first cell opens its
 * row (a SidePanelBlock); a click on any other selects it, and a block of cells
 * can be copied into a sheet and is added up. Anything else a row can do goes
 * in `rowActions`, which shows as a "more" menu at the row's end.
 *
 * What draws again: a selection moves one rectangle, scrolling draws only the
 * rows that come into view, and neither they nor widening or a menu draw a row
 * that is on screen again (DataTableRowBlock). Keep `columns` and the callbacks
 * the same between drawings where you can (a constant, useMemo).
 *
 * Rows can be divided into groups that fold, with the group's totals on its
 * line, and can have rows of their own under them, as deep as needed.
 *
 * Any number of rows: past 150 lines, only those on screen are drawn, so
 * 100,000 scroll smoothly, and the headings stay in view.
 *
 * It is not for a list of things with one name and one detail each: that is a
 * ListGroupBlock. A small grid of figures, years across and measures down, is a
 * NumberGridBlock.
 */
export function DataTableBlock<T>(props: DataTablePropsBlock<T>) {
  const table = useDataTableBlock(props)
  const { asked, refs, columns, view, pins, isAway, isEmpty, narrowed, selection, menus, filters, extras, finding, hasTools, hasFilter, hasTab, hasStart, hasLeft } = table
  const { bare, inText, footer } = asked
  if (isEmpty && !hasStart && !asked.menu) return <>{asked.empty}</>

  const fills = asked.maxHeight === 'fill'
  const isUnderBar = hasTab || hasLeft || extras.all.length > 0
  const findHere = (event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'f') return
    // The page's own search leaves it alone then.
    event.preventDefault()
    finding.set(true)
    refs.frame.current?.parentElement?.parentElement?.querySelector<HTMLInputElement>('.ltm-table-find')?.select()
  }
  return (
    <div className={cn(fills && 'flex h-full min-h-0 flex-1 flex-col', asked.className)} onKeyDown={hasTools && !inText ? findHere : undefined}>
      {isUnderBar && <DataTableBarBlock table={table} />}
      <div
        ref={refs.card}
        data-in-text={inText ? (bare ? 'plain' : 'card') : undefined}
        // Clipped, not hidden: what hides is itself something the headings would stay in.
        className={cn('ltm-table-card', fills && 'flex min-h-0 flex-1 flex-col', !asked.scrollsInParent && !bare && 'overflow-clip', !bare && WORKSPACE_PANEL_CLASS_BLOCK, !bare && [isUnderBar && 'relative', hasTab && 'rounded-tr-none', hasLeft && 'rounded-tl-none'])}
        style={Object.fromEntries(pins.lefts.map((left, at) => [`--table-pin-${at}`, `${left}px`])) as CSSProperties}
      >
        <DataTableMenusBlock table={table} />
        <DataTableCellMenuBlock table={table} />
        <QuickLook table={table} />
        <DataTableExtrasBlock table={table} />
        {narrowed.length > 0 && (
          <DataTableFiltersOnBlock
            filters={narrowed}
            count={hasTab ? undefined : <DataTableCountBlock table={table} />}
            isBare={bare}
            onOpen={hasFilter ? (key, anchor) => menus.show('filter', anchor, key) : undefined}
            onClear={(key) => { if (key === TABLE_PICKED_BLOCK) view.setPicked(null); else filters.clear(key) }}
            onClearAll={view.clear}
            onKeep={hasTools && table.kept.canKeep ? anchor => menus.show('name', anchor) : undefined}
          />
        )}
        {isEmpty ? asked.empty : <InPlaceOfRows table={table} />}
        <DataTableBoxBlock table={table}><LastLines table={table} /></DataTableBoxBlock>
        {footer && !isAway && (
          <div className={cn('border-t border-border/60 px-3.5 py-2 text-label text-muted-foreground', !bare && 'bg-muted/30')}>{footer}</div>
        )}
      </div>
      {columns.hasCells && !hasTab && <DataTableSumBlock store={selection.store} frame={refs.frame} sumOf={selection.sumOf} said={selection.said} />}
    </div>
  )
}
