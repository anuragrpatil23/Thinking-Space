import { useState } from 'react'
import { Columns3, LibraryBig } from 'lucide-react'
import {
  InitialMarkBlock,
  TabWorkspaceBlock,
  useOpenVaultFileBlock,
  useSessionStateBlock,
  useTabRecordsBlock,
  type WorkspaceNavSectionBlock,
} from '@/components/kit'
import BookPageBlock from './BookPageBlock'
import BookPanelBlock from './BookPanelBlock'
import LibraryPageBlock from './LibraryPageBlock'
import StagesPageBlock from './StagesPageBlock'
import { books, BOOK_GROUPS, type BookStatus } from './booksBlock'

// ─────────────────────────────────────────────────────────────────────────────
// STARTER TAB 1 of 4: a set of things, each kept as its own note.
//
// The shape to copy when the person says "I want to keep track of my …".
// It is a workspace, like F9:
//
//   sidebar   the views (Library, Stages), then every book, grouped by where
//             it stands, with a count on each group
//   a view    a page about all the books: when they were finished, the table,
//             and the answer in a few numbers beside it
//   a book    its own page, opened from the sidebar, the table or the board
//
// This file only wires those together: it holds the data, what is selected,
// and the one panel that adds or edits a book. Each page is its own file.
// ─────────────────────────────────────────────────────────────────────────────

/** What the page is showing: one of the views, or one book. */
type Selection = { kind: 'view'; view: 'library' | 'stages' } | { kind: 'book'; id: string }
/** The form panel: closed, adding a book, or editing the book with this id. */
type Panel = { mode: 'closed' } | { mode: 'new'; status: BookStatus } | { mode: 'edit'; id: string }

export default function ReadingListTabOrch() {
  const library = useTabRecordsBlock(books)
  const { records, add, update, remove } = library
  const openFile = useOpenVaultFileBlock()
  // Where you are survives leaving the tab and coming back.
  const [selection, setSelection] = useSessionStateBlock<Selection>('starter-reading-list:selection', { kind: 'view', view: 'library' })
  const [panel, setPanel] = useState<Panel>({ mode: 'closed' })

  // Books are looked up fresh each time, so a page follows a change made elsewhere.
  const selectedBook = selection.kind === 'book' ? records.find(book => book.id === selection.id) ?? null : null
  const editedBook = panel.mode === 'edit' ? records.find(book => book.id === panel.id) ?? null : null
  const done = records.filter(book => book.status === 'done').length
  const openBook = (id: string) => setSelection({ kind: 'book', id })

  const sections: WorkspaceNavSectionBlock[] = [
    {
      id: 'views',
      label: 'Reading list',
      items: [
        { id: 'library', label: 'Library', icon: LibraryBig, active: selection.kind === 'view' && selection.view === 'library', onSelect: () => setSelection({ kind: 'view', view: 'library' }) },
        { id: 'stages', label: 'Stages', icon: Columns3, active: selection.kind === 'view' && selection.view === 'stages', onSelect: () => setSelection({ kind: 'view', view: 'stages' }) },
      ],
    },
    {
      id: 'books',
      label: 'Books',
      trailing: `${done}/${records.length} read`,
      groups: BOOK_GROUPS.map((group) => {
        const members = records.filter(book => book.status === group.id).sort((a, b) => a.title.localeCompare(b.title))
        return {
          id: group.id,
          label: group.label,
          hint: group.hint,
          count: String(members.length),
          items: members.map(book => ({
            id: book.id,
            label: book.title,
            title: book.author ? `${book.title} · ${book.author}` : book.title,
            leading: <InitialMarkBlock name={book.title} />,
            phoneLeading: <InitialMarkBlock name={book.title} size={22} />,
            active: selection.kind === 'book' && selection.id === book.id,
            onSelect: () => openBook(book.id),
          })),
        }
      }),
    },
  ]

  return (
    <TabWorkspaceBlock tab="starter-reading-list" title="Reading list" sections={sections}>
      {selection.kind === 'book' ? (
        <BookPageBlock
          book={selectedBook}
          loading={library.status === 'loading'}
          onEdit={() => selectedBook && setPanel({ mode: 'edit', id: selectedBook.id })}
          onSetStatus={status => selectedBook && void update(selectedBook.id, { status })}
          onOpenFile={() => selectedBook && openFile(selectedBook.path)}
          onRemove={() => {
            if (!selectedBook) return
            setSelection({ kind: 'view', view: 'library' })
            void remove(selectedBook.id)
          }}
          onBack={() => setSelection({ kind: 'view', view: 'library' })}
        />
      ) : selection.view === 'stages' ? (
        <StagesPageBlock
          library={library}
          onOpenBook={openBook}
          onAdd={status => setPanel({ mode: 'new', status })}
          onMove={(id, status) => void update(id, { status })}
        />
      ) : (
        <LibraryPageBlock
          library={library}
          onOpenBook={openBook}
          onAdd={() => setPanel({ mode: 'new', status: 'to-read' })}
          onOpenFile={openFile}
          onRemove={id => void remove(id)}
        />
      )}

      {/* One panel for both adding and editing: the same fields either way. */}
      {panel.mode !== 'closed' && (panel.mode === 'new' || editedBook) && (
        <BookPanelBlock
          // A different book is a different form: start its fields again.
          key={panel.mode === 'edit' ? panel.id : 'new'}
          book={editedBook}
          startStatus={panel.mode === 'new' ? panel.status : 'to-read'}
          onClose={() => setPanel({ mode: 'closed' })}
          onSave={async (values) => {
            if (editedBook) {
              await update(editedBook.id, values)
            } else {
              const added = await add(values)
              if (!added) return
              openBook(added.id)
            }
            setPanel({ mode: 'closed' })
          }}
          actions={[]}
        />
      )}
    </TabWorkspaceBlock>
  )
}
