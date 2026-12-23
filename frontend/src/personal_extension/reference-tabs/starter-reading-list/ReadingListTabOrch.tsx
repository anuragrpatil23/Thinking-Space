import { useState } from 'react'
import { Columns3, LibraryBig, Waypoints } from 'lucide-react'
import {
  InitialMarkBlock, InspectorLinksBlock, InspectorPanelBlock, InspectorSectionBlock, RecordPanelBlock,
  RecordPanelSectionBlock, TabWorkspaceBlock, formatTabDayBlock, useTabPlaceBlock, type WorkspaceNavSectionBlock,
  StateLineBlock,
} from '@/components/kit/UIKit'
import { useTabRecordsBlock } from '@/components/kit/DataKit'
import { MarkdownTextBlock, useOpenVaultFileBlock } from '@/components/kit/DocumentKit'
import BookPageBlock from './BookPageBlock'
import BookPanelBlock from './BookPanelBlock'
import LibraryPageBlock from './LibraryPageBlock'
import MapPageBlock from './MapPageBlock'
import StagesPageBlock from './StagesPageBlock'
import { books, BOOK_GROUPS, BOOK_STATUS_FILL, BOOK_STATUS_LABEL, bookDay, type BookStatus } from './booksBlock'

// ─────────────────────────────────────────────────────────────────────────────
// REFERENCE TAB: a set of things, each kept as its own note.
//
// The shape to copy when the person says "I want to keep track of my …".
// It is a workspace, like F9:
//
//   sidebar    the views (Library, Stages, Map), then every book, grouped by
//              where it stands, with a count on each group
//   a view     a page about all the books: when they were finished, the table,
//              and the answer in a few numbers beside it
//   the Map    the books as a board on a canvas, joined by what led to what;
//              the book selected on it shows in the inspector beside the board,
//              and "Read its notes" opens them in a panel over the page
//   a book     its own page, opened from the sidebar, the table or the board
//
// This file only wires those together: it holds the data, what is selected,
// and the one panel that adds or edits a book. Each page is its own file.
// ─────────────────────────────────────────────────────────────────────────────

/** What the page is showing: one of the views, or one book. */
type Selection = { kind: 'view'; view: 'library' | 'stages' | 'map' } | { kind: 'book'; id: string }
/** The form panel: closed, adding a book, or editing the book with this id. */
type Panel = { mode: 'closed' } | { mode: 'new'; status: BookStatus } | { mode: 'edit'; id: string }

export default function ReadingListTabOrch() {
  const library = useTabRecordsBlock(books)
  const { records, add, update, remove } = library
  const openFile = useOpenVaultFileBlock()
  // Where you are survives leaving the tab and coming back.
  const [selection, setSelection] = useTabPlaceBlock<Selection>('starter-reading-list', { kind: 'view', view: 'library' })
  const [panel, setPanel] = useState<Panel>({ mode: 'closed' })
  // On the Map: the book selected on the board (shown in the inspector), and the one being read in the panel.
  const [mapSelectedId, setMapSelectedId] = useState<string | null>(null)
  const [readingId, setReadingId] = useState<string | null>(null)

  // Books are looked up fresh each time, so a page follows a change made elsewhere.
  const selectedBook = selection.kind === 'book' ? records.find(book => book.id === selection.id) ?? null : null
  const editedBook = panel.mode === 'edit' ? records.find(book => book.id === panel.id) ?? null : null
  const done = records.filter(book => book.status === 'done').length
  const openBook = (id: string) => setSelection({ kind: 'book', id })
  const onMap = selection.kind === 'view' && selection.view === 'map'
  const mapSelected = onMap && mapSelectedId ? records.find(book => book.id === mapSelectedId) ?? null : null
  const reading = readingId ? records.find(book => book.id === readingId) ?? null : null
  const titleOf = (id: string) => records.find(book => book.id === id)?.title ?? id

  const sections: WorkspaceNavSectionBlock[] = [
    {
      id: 'views',
      label: 'Reading list',
      items: [
        { id: 'library', label: 'Library', icon: LibraryBig, active: selection.kind === 'view' && selection.view === 'library', onSelect: () => setSelection({ kind: 'view', view: 'library' }) },
        { id: 'stages', label: 'Stages', icon: Columns3, active: selection.kind === 'view' && selection.view === 'stages', onSelect: () => setSelection({ kind: 'view', view: 'stages' }) },
        { id: 'map', label: 'Map', icon: Waypoints, active: onMap, onSelect: () => setSelection({ kind: 'view', view: 'map' }) },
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
    <TabWorkspaceBlock
      tab="starter-reading-list"
      title="Reading list"
      sections={sections}
      // The inspector: what is selected on the board, beside it. It says how the book
      // connects, and the board stays usable next to it, so you can click one box after another.
      inspector={mapSelected && (
        <InspectorPanelBlock
          meta={`${BOOK_STATUS_LABEL[mapSelected.status]} · ${formatTabDayBlock(bookDay(mapSelected))}`}
          title={mapSelected.title}
          action={{ label: 'Read its notes', onClick: () => setReadingId(mapSelected.id) }}
          onClose={() => setMapSelectedId(null)}
        >
          {mapSelected.led_by && records.some(book => book.id === mapSelected.led_by) && (
            <InspectorSectionBlock label="Led here by">
              <InspectorLinksBlock links={[{ key: mapSelected.led_by, label: titleOf(mapSelected.led_by), onOpen: () => setMapSelectedId(mapSelected.led_by) }]} />
            </InspectorSectionBlock>
          )}
          {records.some(book => book.led_by === mapSelected.id) && (
            <InspectorSectionBlock label="Led to">
              <InspectorLinksBlock links={records.filter(book => book.led_by === mapSelected.id).map(book => ({ key: book.id, kind: BOOK_STATUS_LABEL[book.status].toLowerCase(), label: book.title, onOpen: () => setMapSelectedId(book.id) }))} />
            </InspectorSectionBlock>
          )}
          <InspectorSectionBlock label="Book">
            <InspectorLinksBlock links={[{ key: 'page', label: 'Open its page', note: mapSelected.author || undefined, onOpen: () => openBook(mapSelected.id) }]} />
          </InspectorSectionBlock>
        </InspectorPanelBlock>
      )}
    >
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
      ) : selection.view === 'map' ? (
        <MapPageBlock library={library} selectedId={mapSelectedId} onSelect={setMapSelectedId} onAdd={() => setPanel({ mode: 'new', status: 'to-read' })} />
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
          others={records.filter(book => book.id !== editedBook?.id)}
          startStatus={panel.mode === 'new' ? panel.status : 'to-read'}
          onClose={() => setPanel({ mode: 'closed' })}
          onSave={async (values) => {
            if (editedBook) {
              await update(editedBook.id, values)
            } else {
              const added = await add(values)
              if (!added) return
              // On the Map a new book is selected where it lands; elsewhere its page opens.
              if (onMap) setMapSelectedId(added.id)
              else openBook(added.id)
            }
            setPanel({ mode: 'closed' })
          }}
          actions={[]}
        />
      )}

      {/* The record panel: one thing opened up to read, over the page, without leaving it. */}
      {reading && (
        <RecordPanelBlock
          panelKey="starter-reading-list-notes"
          viewKey={reading.id}
          fill={BOOK_STATUS_FILL[reading.status]}
          kind={BOOK_STATUS_LABEL[reading.status]}
          title={reading.title}
          subtitle={reading.author || null}
          date={formatTabDayBlock(bookDay(reading))}
          // The path down to this book, drawn beside the panel as the board draws it.
          levelWords={['Led by', 'This book']}
          outline={[
            ...(reading.led_by && records.some(book => book.id === reading.led_by)
              ? [{ key: reading.led_by, depth: 0, label: titleOf(reading.led_by), fill: BOOK_STATUS_FILL[records.find(book => book.id === reading.led_by)!.status], current: false, onOpen: () => setReadingId(reading.led_by) }]
              : []),
            { key: reading.id, depth: 1, label: reading.title, fill: BOOK_STATUS_FILL[reading.status], current: true, onOpen: () => undefined },
          ]}
          onClose={() => setReadingId(null)}
        >
          <RecordPanelSectionBlock title="Notes">
            {reading.body.trim()
              ? <div className="text-title leading-[1.65]"><MarkdownTextBlock text={reading.body} /></div>
              // A gap in the data shows as a gap, in words.
              : <StateLineBlock inline kind="empty">No notes written yet.</StateLineBlock>}
          </RecordPanelSectionBlock>
        </RecordPanelBlock>
      )}
    </TabWorkspaceBlock>
  )
}
