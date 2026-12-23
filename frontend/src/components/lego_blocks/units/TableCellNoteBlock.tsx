import { useMemo } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import type { TableCellBlock, TableDocumentBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'

/** Over an Excel table: the formula in the chosen cell, why a cell cannot be typed in, and what a save cannot keep. */
export default function TableCellNoteBlock({ table, cell, name, isEditing, hasChanges, onReplaceFormula }: {
  table: TableDocumentBlock
  cell: TableCellBlock | null
  /** The cell's address: D3. */
  name: string
  isEditing: boolean
  hasChanges: boolean
  onReplaceFormula: () => void
}) {
  const excel = cell?.excel
  const formula = excel?.formula
  const typedFormula = useMemo(() => isEditing && table.sheets.some(({ rows }) => rows.some(row => row.some(({ value, excel: own }) => value.length > 1 && value.startsWith('=') && value !== own?.text))), [isEditing, table])
  const notes = [
    ...(isEditing ? table.excel?.notices ?? [] : []),
    ...(typedFormula ? ['A formula typed here is saved as text: this table does not work formulas out. Write it in Excel.'] : []),
    ...(table.excel?.hasFormulas && (table.excel.oldResults || (isEditing && hasChanges)) ? ['The results of formulas are from before the last change. Excel works them out again when it opens this file.'] : []),
  ]
  const locked = isEditing ? excel?.locked : undefined
  if (formula === undefined && !locked && notes.length === 0) return null
  return (
    <div className="space-y-1 border-b border-border/30 px-5 py-2 text-label text-muted-foreground">
      {formula !== undefined && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>Formula in {name}{excel?.copiedFrom ? `, copied from ${excel.copiedFrom}` : ''}</span>
          <code className="min-w-0 break-all rounded-control bg-muted px-1.5 py-0.5 text-foreground">={formula}</code>
          {excel?.raw === '' && <span>No result in the file yet: Excel works it out when it opens it and saves.</span>}
          {isEditing && !locked && excel?.raw !== '' && <Button type="button" size="sm" variant="outline" onClick={onReplaceFormula}>Replace with its result</Button>}
        </div>
      )}
      {locked && <p>{name}: {locked}</p>}
      {notes.map(note => <p key={note}>{note}</p>)}
    </div>
  )
}
