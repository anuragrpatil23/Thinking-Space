import { useMemo, type ReactNode } from 'react'
import { extractTextFromNode } from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import { DataTableBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { noteTableColumnBlock, noteTableValueBlock } from '@/services/lego_blocks/units/noteTableBlock'

export interface NoteTableCellBlock { drawn: ReactNode; align?: 'left' | 'right' | 'center' }
export interface NoteTableContentBlock { headings: NoteTableCellBlock[]; rows: NoteTableCellBlock[][] }

interface NoteRow { id: string; drawn: ReactNode[]; words: string[] }
/** From here on it is a table to work with, and takes the card and its tools. */
const FULL_FROM_ROWS = 12
const keyOf = (row: NoteRow) => row.id

/** The shared table over a table in a note. Loaded when a note has one (NoteTableBlock). */
export default function NoteDataTableBlock({ content }: { content: NoteTableContentBlock }) {
  const { rows, columns } = useMemo(() => {
    const rows = content.rows.map((cells, at): NoteRow => ({ id: String(at), drawn: cells.map(cell => cell.drawn), words: cells.map(cell => extractTextFromNode(cell.drawn)) }))
    const columns = content.headings.map((heading, at): DataTableColumnBlock<NoteRow> => {
      const holds = noteTableColumnBlock(rows.map(row => row.words[at] ?? ''))
      const name = extractTextFromNode(heading.drawn)
      const align = heading.align ?? (holds.isFigure ? 'right' : 'left')
      return {
        key: `c${at}`,
        header: heading.drawn,
        filterName: name || `Column ${at + 1}`,
        align: align === 'right' ? 'right' : 'left',
        headerClassName: align === 'center' ? 'text-center' : undefined,
        className: [align === 'center' && 'text-center', holds.isLong ? 'min-w-[160px]' : name.length > 14 && 'min-w-[120px]', holds.isWhole && '!whitespace-nowrap'].filter(Boolean).join(' ') || undefined,
        // Nothing is added to the note's words, not even a dash: highlights are found by them.
        blank: '',
        cell: row => row.drawn[at],
        value: row => noteTableValueBlock(row.words[at] ?? '', holds),
        formatValue: holds.formatValue,
      }
    })
    return { rows, columns }
  }, [content])
  const isFull = rows.length >= FULL_FROM_ROWS
  return <DataTableBlock inText bare={!isFull} tools={isFull} rows={rows} columns={columns} rowKey={keyOf} rowAlign="top" layoutId={false} className="my-3" />
}
