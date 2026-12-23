import { BookOpen, Plus } from 'lucide-react'
import { BoardBlock, DataStateBlock, EmptyStateBlock, TabPageBlock } from '@/components/kit/UIKit'
import type { UseTabRecordsBlock } from '@/components/kit/DataKit'
import { BOOK_GROUPS, type BookStatus, type books } from './booksBlock'

// The Stages view: the same books as a board, for the one thing a board is
// good at: moving a book to its next stage. A move saves at once.

export default function StagesPageBlock({
  library,
  onOpenBook,
  onAdd,
  onMove,
}: {
  library: UseTabRecordsBlock<typeof books.fields>
  onOpenBook: (id: string) => void
  onAdd: (status: BookStatus) => void
  onMove: (id: string, status: BookStatus) => void
}) {
  const { status, records, unreadable, error, reload } = library
  return (
    <TabPageBlock title="Stages" description="Move a book to where it stands now." actions={[{ key: 'add', label: 'Add book', icon: Plus, primary: true, onClick: () => onAdd('to-read') }]}>
      <DataStateBlock
        status={status}
        error={error}
        onRetry={reload}
        unreadable={unreadable}
        isEmpty={records.length === 0}
        empty={<EmptyStateBlock icon={BookOpen} title="No books yet" description="Add one and it will appear under To read." action={{ label: 'Add book', icon: Plus, onClick: () => onAdd('to-read') }} />}
      >
        <BoardBlock
          columns={BOOK_GROUPS.map(group => ({ id: group.id, title: group.label }))}
          items={records}
          itemKey={book => book.id}
          columnOf={book => book.status}
          onMove={(book, columnId) => onMove(book.id, columnId as BookStatus)}
          onCardClick={book => onOpenBook(book.id)}
          onAdd={columnId => onAdd(columnId as BookStatus)}
          renderCard={book => (
            <>
              <span className="block font-medium">{book.title}</span>
              {book.author && <span className="mt-0.5 block text-label text-muted-foreground">{book.author}</span>}
            </>
          )}
        />
      </DataStateBlock>
    </TabPageBlock>
  )
}
