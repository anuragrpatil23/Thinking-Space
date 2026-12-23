import { useMemo, useState } from 'react'
import { Button, DataTableBlock, EmptyStateBlock, type DataTableColumnBlock } from '@/components/kit/UIKit'
import { SqlQueryFieldBlock, useTabSqlBlock, type TabSqlResultBlock, type TabSqlTableBlock } from '@/components/kit/DataKit'

// The gallery's SQL box: the twenty years of spending as a table called
// `spending`, a saved query `rent` others can use by name, and the answer in a
// DataTableBlock (so it sorts and filters by its headings). Desktop app only.

type Row = TabSqlResultBlock['rows'][number]

export default function GallerySqlBlock({ spending }: { spending: Array<{ day: string; what: string; amount: number }> }) {
  const tables = useMemo<TabSqlTableBlock[]>(() => [{
    name: 'spending',
    columns: [{ name: 'day', type: 'date' }, { name: 'what', type: 'text' }, { name: 'amount', type: 'decimal' }],
    rows: spending,
  }], [spending])
  const views = useMemo(() => [{ name: 'rent', sql: "SELECT * FROM spending WHERE what = 'Rent'" }], [])
  const sql = useTabSqlBlock(tables, views)
  const [text, setText] = useState("SELECT what, COUNT(*) AS days, SUM(amount) AS total\nFROM spending\nWHERE day >= DATE '2020-01-01'\nGROUP BY what\nORDER BY total DESC")

  const columns = useMemo<Array<DataTableColumnBlock<Row>>>(() => (sql.result?.columns ?? []).map(column => ({
    key: column.name,
    header: column.name,
    align: column.kind === 'number' || column.kind === 'decimal' ? 'right' : 'left',
    sortValue: row => (column.kind === 'decimal' && row[column.name] !== null ? Number(row[column.name]) : row[column.name]),
    filterValue: row => (row[column.name] === null ? null : String(row[column.name])),
    cell: row => (row[column.name] === null ? null : String(row[column.name])),
  })), [sql.result])

  const place = useMemo(() => new Map((sql.result?.rows ?? []).map((row, index) => [row, String(index)])), [sql.result])

  if (!sql.available) return <EmptyStateBlock title="SQL runs in the desktop app" description="Open this tab in Thinking Space on a computer to try the SQL box." />

  return (
    <div className="space-y-3">
      <SqlQueryFieldBlock
        value={text}
        onChange={setText}
        onRun={next => void sql.run(next)}
        tables={[{ name: 'spending', columns: ['day', 'what', 'amount'] }, { name: 'rent', columns: ['day', 'what', 'amount'] }]}
        problem={sql.problem}
      />
      <div className="flex items-center gap-2">
        <Button onClick={() => void sql.run(text)} busy={sql.busy} busyLabel="Running…">Run</Button>
        {sql.busy && <Button variant="outline" onClick={sql.stop}>Stop</Button>}
        {sql.result && <span className="text-label text-muted-foreground">{sql.result.rows.length.toLocaleString()} rows in {sql.result.took} ms{sql.result.truncated ? ' (more not shown)' : ''}</span>}
      </div>
      {sql.result && (
        <DataTableBlock key={sql.result.columns.map(column => column.name).join('|')} rows={sql.result.rows} columns={columns} rowKey={row => place.get(row) ?? ''} filterable dense maxHeight={360} />
      )}
    </div>
  )
}
