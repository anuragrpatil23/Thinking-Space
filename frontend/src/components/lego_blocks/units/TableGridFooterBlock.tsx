import { useCallback, useState } from 'react'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

/** Under a table being edited: so many rows and columns more, at the end. */
export default function TableGridFooterBlock({
  onAddRowsAndColumns,
}: {
  onAddRowsAndColumns: (rowCount: number, columnCount: number) => void
}) {
  const [rowValue, setRowValue] = useState(1)
  const [rawRowValue, setRawRowValue] = useState('1')
  const [columnValue, setColumnValue] = useState(0)
  const [rawColumnValue, setRawColumnValue] = useState('0')

  const commitAddRowsAndColumns = useCallback(() => {
    onAddRowsAndColumns(rowValue, columnValue)
  }, [columnValue, onAddRowsAndColumns, rowValue])

  return (
    <div className="dsg-add-row">
      <button type="button" className="dsg-add-row-btn" onClick={commitAddRowsAndColumns}>
        Add
      </button>
      <InputBlock bare
        className="dsg-add-row-input"
        value={rawRowValue}
        onBlur={() => setRawRowValue(String(rowValue))}
        type="number"
        min={1}
        onChange={(event) => {
          setRawRowValue(event.target.value)
          setRowValue(Math.max(1, Math.round(Number.parseInt(event.target.value || '0', 10) || 0)))
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commitAddRowsAndColumns()
          }
        }}
      />
      <span>rows</span>
      <InputBlock bare
        className="dsg-add-row-input"
        value={rawColumnValue}
        onBlur={() => setRawColumnValue(String(columnValue))}
        type="number"
        min={0}
        onChange={(event) => {
          setRawColumnValue(event.target.value)
          setColumnValue(Math.max(0, Math.round(Number.parseInt(event.target.value || '0', 10) || 0)))
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commitAddRowsAndColumns()
          }
        }}
      />
      <span>columns</span>
    </div>
  )
}
