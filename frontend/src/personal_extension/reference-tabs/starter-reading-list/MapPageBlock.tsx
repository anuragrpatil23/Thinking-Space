import { useMemo } from 'react'
import { BookOpen, Plus } from 'lucide-react'
import {
  BoardPageBlock,
  BoardSheetBlock,
  Button,
  EmptyStateBlock,
  LinkedBoardBlock,
  LoadingStateBlock,
  TabPageBlock,
  layoutLinkedBoardBlock,
  useBoardDotsBlock,
  type UseTabRecordsBlock,
} from '@/components/kit'
import { BOOK_STATUS_FILL, BOOK_STATUS_LABEL, bookDay, type books } from './booksBlock'

// The Map view: the same books as a board on a canvas, joined by what led to
// what. Time runs down; a book sits under the one that led to it. The board is
// the whole page: drag to move it, pinch or ctrl-scroll to zoom, and the small
// map in the corner shows where you are.
//
// Clicking a title selects the book; the inspector beside the board (set by
// the frame, in ReadingListTabOrch) then says how it connects.

export default function MapPageBlock({
  library,
  selectedId,
  onSelect,
  onAdd,
}: {
  library: UseTabRecordsBlock<typeof books.fields>
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
}) {
  const { status, records } = library
  const [dots, setDots] = useBoardDotsBlock()
  // The places are worked out from the links, never stored: add a book and the board redraws itself.
  const layout = useMemo(
    () => layoutLinkedBoardBlock(records.map(book => ({ id: book.id, day: bookDay(book), parents: book.led_by ? [book.led_by] : [] }))),
    [records],
  )
  const byId = useMemo(() => new Map(records.map(book => [book.id, book])), [records])

  if (status === 'loading' || records.length === 0) {
    return (
      <TabPageBlock title="Map" description="What led to what.">
        {status === 'loading' ? <LoadingStateBlock rows={3} /> : (
          <EmptyStateBlock icon={BookOpen} title="No books yet" description="Add a couple, say which led to which, and they appear here joined by arrows." action={{ label: 'Add book', icon: Plus, onClick: onAdd }} />
        )}
      </TabPageBlock>
    )
  }

  return (
    // A board that is the page: one slim bar that never moves, the canvas under it.
    <BoardPageBlock canvas onBack={null} backLabel="" title="Map: what led to what" actions={<Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={onAdd}><Plus className="h-4 w-4" />Add book</Button>}>
      <BoardSheetBlock canvas fill dots={dots} onDotsChange={setDots}>
        <LinkedBoardBlock
          title="Reading list"
          layout={layout}
          boxOf={(id) => {
            const book = byId.get(id)
            return {
              kind: book ? BOOK_STATUS_LABEL[book.status] : '',
              title: book?.title ?? id,
              fill: book ? BOOK_STATUS_FILL[book.status] : 'white',
              note: book?.author || undefined,
            }
          }}
          selected={selectedId}
          onSelect={onSelect}
        />
      </BoardSheetBlock>
    </BoardPageBlock>
  )
}
