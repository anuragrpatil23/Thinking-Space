import type { useTableEditsBlock } from '@/components/lego_blocks/hooks/units/useTableEditsBlock'
import { DataTableChoicesBlock, DataTableEditorBlock } from '@/components/lego_blocks/units/ui/DataTableEditorBlock'
import type { TableBlockPlaceBlock } from '@/components/lego_blocks/units/ui/DataTableSelectionBlock'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import type { TableSelectionBoxBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import { tableColumnNameBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/** The field, or the menu of choices, at the cell being changed, wherever its row stands now. */
export function DataTableCellEditBlock<T>({ edits, columns, count, rowAt, placeOf, lineElement, reveal }: {
  edits: ReturnType<typeof useTableEditsBlock<T>>
  /** Those on screen. */
  columns: Array<DataTableColumnBlock<T>>
  /** How many lines there are. */
  count: number
  /** The key of the row on a line; `null` where there is none. */
  rowAt: (line: number) => string | null
  placeOf: (box: TableSelectionBoxBlock) => TableBlockPlaceBlock | null
  lineElement: (line: number) => Element | null
  reveal: (line: number, column: number) => void
}) {
  const { editing } = edits
  const column = editing ? columns[editing.column] : undefined
  if (!editing || !column) return null
  // Rows read anew meanwhile may have moved the one being changed: the field goes with it.
  const isStill = (at: number) => rowAt(at) === editing.key
  const line = isStill(editing.line) ? editing.line : Array.from({ length: count }, (_, at) => at).find(isStill) ?? -1
  const place = line >= 0 ? placeOf({ top: line, bottom: line, left: editing.column, right: editing.column }) : null
  if (!place) return null
  const edit = column.edit === true ? undefined : column.edit
  const id = `${editing.key}:${editing.column}`
  if (edit?.choices) {
    const cell = lineElement(line)?.querySelector(`td[data-col="${editing.column}"]`)?.getBoundingClientRect()
    return (
      <DataTableChoicesBlock
        key={id}
        at={{ x: cell?.left ?? 0, y: cell?.bottom ?? 0 }}
        choices={edit.choices}
        now={editing.words}
        label={column.filterLabel ?? String}
        canBeEmpty={!edit.required}
        onEnd={edits.end}
      />
    )
  }
  return (
    <DataTableEditorBlock
      key={id}
      place={place}
      name={tableColumnNameBlock(column)}
      words={editing.words}
      isTyped={editing.isTyped}
      isRight={column.align === 'right'}
      onEnd={edits.end}
      onNext={(step) => {
        for (let at = editing.column + step; at >= 0 && at < columns.length; at += step) if (edits.start(line, at)) { reveal(line, at); return }
      }}
    />
  )
}
