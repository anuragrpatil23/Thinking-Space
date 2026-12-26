import { useEffect, useMemo, useRef, useState } from 'react'
import { DataTableBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import type { MadeOfPaperBlock } from '@/services/lego_blocks/units/madeOfBlock'
import { sheetPaperBlock, type SheetPaperRowBlock } from '@/services/lego_blocks/units/sheetPaperBlock'
import type { SheetRowsBlock } from '@/services/lego_blocks/units/sheetRowsBlock'
import { readTabSheetOrch } from '@/services/orchestrators/tabDocumentsOrch'

/** What a compact line of the shared table is high. */
const LINE = 28

/** A spreadsheet behind a figure: its sheet as it is in the file, with the row in question marked and in sight. */
export function MadeOfSheetBlock({ paper, tab }: { paper: MadeOfPaperBlock & { path: string }; tab: string }) {
  const { path, sheet, row } = paper
  const [read, setRead] = useState<{ sheets?: SheetRowsBlock['sheets']; problem?: string } | null>(null)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let isHere = true
    readTabSheetOrch(tab, { path }, { passwords: 'saved' }).then(
      ({ sheets }) => { if (isHere) setRead({ sheets }) },
      (error: unknown) => { if (isHere) setRead({ problem: error instanceof Error ? error.message : String(error) }) },
    )
    return () => { isHere = false }
  }, [tab, path])
  const shown = useMemo(() => read?.sheets && sheetPaperBlock(read.sheets, { sheet, row }), [read, sheet, row])
  const columns = useMemo((): Array<DataTableColumnBlock<SheetPaperRowBlock>> => !shown?.columns ? [] : [
    { key: 'row', header: 'Row', align: 'right', value: one => one.row },
    ...shown.columns.map(({ name, isNumber }, at): DataTableColumnBlock<SheetPaperRowBlock> => ({ key: `c${at}`, header: name, align: isNumber ? 'right' : 'left', value: one => one.cells[at], blank: '' })),
  ], [shown])
  const at = shown?.at ?? -1
  useEffect(() => {
    if (at < 0) return
    const box = [...root.current?.querySelectorAll<HTMLElement>('*') ?? []].find(one => /auto|scroll/.test(getComputedStyle(one).overflowY))
    if (box) box.scrollTop = Math.max(0, (at + 1.5) * LINE - box.clientHeight / 2)
  }, [at, columns])

  if (!read) return <LoadingStateBlock />
  if (!shown?.columns) return <ErrorStateBlock title="This spreadsheet could not be shown" description={`${path}. ${read.problem ?? shown?.problem ?? ''}`} />
  return (
    <div ref={root}>
      {shown.problem && <p className="mb-2 text-label text-muted-foreground">{shown.problem}</p>}
      <DataTableBlock
        rows={shown.rows} columns={columns} rowKey={one => String(one.row)} selectedKey={at < 0 ? null : String(row)}
        compact headings naturalWidth pinFirstColumn phone="table" layoutId={false} sortable={false} tools={false} maxHeight={420}
      />
    </div>
  )
}
