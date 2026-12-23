import { Children, Component, isValidElement, Suspense, useMemo, type ComponentPropsWithoutRef, type ReactElement, type ReactNode } from 'react'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'
import type { NoteTableCellBlock, NoteTableContentBlock } from '@/components/lego_blocks/units/ui/NoteDataTableBlock'

const NoteDataTable = preloadableLazyBlock(() => import('@/components/lego_blocks/units/ui/NoteDataTableBlock'))
/** Past this many cells a table is drawn as plain text is: every row of it stands on the page, for Find and for print. */
const MOST_CELLS = 5_000

type Drawn = ReactElement<{ children?: ReactNode; style?: { textAlign?: string } }>
const elementsIn = (node: ReactNode): Drawn[] => Children.toArray(node).filter((child): child is Drawn => isValidElement(child))
const cellsIn = (row: Drawn): NoteTableCellBlock[] => elementsIn(row.props.children).map(({ props }) => {
  const align = props.style?.textAlign
  return { drawn: props.children, align: align === 'left' || align === 'right' || align === 'center' ? align : undefined }
})

/** What the markdown made of a table: its heading and its rows. `null` for anything but a plain one. */
function noteTableContent(children: ReactNode): NoteTableContentBlock | null {
  const [head, body, ...others] = elementsIn(children)
  if (head?.type !== 'thead' || body?.type !== 'tbody' || others.length > 0) return null
  const [heading, ...more] = elementsIn(head.props.children)
  if (!heading || more.length > 0) return null
  const headings = cellsIn(heading)
  const rows = elementsIn(body.props.children).map(cellsIn)
  const isPlain = headings.length > 0 && rows.length > 0 && rows.every(row => row.length === headings.length) && rows.length * headings.length <= MOST_CELLS
  return isPlain ? { headings, rows } : null
}

/** A table that cannot be drawn takes nothing with it: the note shows it as it always did. */
class PlainOnError extends Component<{ plain: ReactNode; children: ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false }
  static getDerivedStateFromError() { return { hasFailed: true } }
  render() { return this.state.hasFailed ? this.props.plain : this.props.children }
}

/**
 * A table in a note that is being read. A short one stays quiet: lines, and
 * headings that sort. From 12 rows on it is the shared table with its tools.
 * All of it is a way of looking: the note is never written to. On a phone, and
 * where a table is not a plain one, it is drawn as text is.
 */
export function NoteTableBlock({ node: _, children, ...props }: ComponentPropsWithoutRef<'table'> & { node?: unknown }) {
  const { isPhone } = useTabLayoutBlock()
  const content = useMemo(() => (isPhone ? null : noteTableContent(children)), [isPhone, children])
  const plain = <table {...props}>{children}</table>
  if (!content) return plain
  return <PlainOnError key={content.headings.length} plain={plain}><Suspense fallback={plain}><NoteDataTable content={content} /></Suspense></PlainOnError>
}
