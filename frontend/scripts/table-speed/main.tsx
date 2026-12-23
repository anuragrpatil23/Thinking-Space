// The page table-speed/run.mjs drives: the shared table with made-up rows.
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MemoryRouter } from 'react-router-dom'
import '@/index.css'
import { DataTableBlock, type DataTableColumnBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'

type Row = Record<string, string | number>
const q = new URLSearchParams(location.search)
const count = Number(q.get('rows') ?? 1000)
const WORDS = ['Tomato', 'Basil', 'Runner bean', 'Carrot', 'Leek', 'Kale', 'Garlic', 'Pumpkin', 'Mint', 'Sage']
let seed = 7
const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const rows: Row[] = Array.from({ length: count }, (_, i) => {
  const row: Row = { id: `r${i}`, c0: `${WORDS[Math.floor(next() * 10)]} ${Math.floor(next() * count)}` }
  for (let c = 1; c < 20; c++) {
    row[`c${c}`] = c % 4 === 1 ? WORDS[Math.floor(next() * 10)] : c % 4 === 2 ? `2026-${String(1 + Math.floor(next() * 12)).padStart(2, '0')}-${String(1 + Math.floor(next() * 28)).padStart(2, '0')}` : Math.round(next() * 1e5) / 100
  }
  return row
})
const speed = { cells: 0, table: 0 }
;(window as unknown as { speed: typeof speed }).speed = speed
const columns: Array<DataTableColumnBlock<Row>> = Array.from({ length: 20 }, (_, c) => ({
  key: `c${c}`,
  header: `Column ${c}`,
  width: c === 0 ? '180px' : '120px',
  align: c % 4 === 3 || (c % 4 === 0 && c > 0) ? 'right' as const : undefined,
  cell: (row: Row) => { speed.cells += 1; return <span className="font-medium">{row[`c${c}`]}</span> },
  sortValue: (row: Row) => row[`c${c}`],
  filterValue: c % 4 === 1 ? (row: Row) => String(row[`c${c}`]) : undefined,
}))
const rowKey = (row: Row) => String(row.id)
const root = createRoot(document.getElementById('root')!)
const start = performance.now()
flushSync(() => root.render(
  <MemoryRouter><div className="ltm-app-shell bg-background p-4 text-foreground" style={{ width: 1200 }}>
    <DataTableBlock rows={rows} columns={columns} rowKey={rowKey} dense filterable pinFirstColumn maxHeight={640} tableWidth="2460px" />
  </div></MemoryRouter>,
))
void document.body.offsetHeight
speed.table = performance.now() - start
