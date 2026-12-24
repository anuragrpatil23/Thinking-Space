import { useMemo, useState } from 'react'
import { BookOpen, Plus } from 'lucide-react'
import {
  DataStateBlock, DataTableBlock, EmptyStateBlock, InitialMarkBlock, MonthStripBlock, SearchFieldBlock,
  SummaryPanelBlock, TabPageBlock, TableCellBlock, formatTabCountBlock, formatTabDayBlock,
  formatTabDayFromNowBlock, formatTabNumberBlock, toTabDayBlock,
} from '@/kit/UIKit'
import type { UseTabRecordsBlock } from '@/kit/DataKit'
import { BOOK_GROUPS, type Book, type books } from './booksBlock'

// The Library view: every book at once. It reads top to bottom as an answer:
// when did I finish them (the month strip), what is there (the table), and,
// beside both, the answer in a few numbers (the summary column).

function daysAgo(count: number): string {
  const date = new Date()
  date.setDate(date.getDate() - count)
  return toTabDayBlock(date)
}

export default function LibraryPageBlock({
  library,
  onOpenBook,
  onAdd,
  onOpenFile,
  onRemove,
}: {
  library: UseTabRecordsBlock<typeof books.fields>
  onOpenBook: (id: string) => void
  onAdd: () => void
  onOpenFile: (path: string) => void
  onRemove: (id: string) => void
}) {
  const { status, records, unreadable, error, reload } = library
  const [query, setQuery] = useState('')
  const [view, setView] = useState('all')
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase()
    if (!words) return records
    return records.filter(book => `${book.title} ${book.author} ${book.tags.join(' ')}`.toLowerCase().includes(words))
  }, [records, query])

  const finished = records.filter((book): book is Book & { finished: string } => book.status === 'done' && book.finished !== null)
  const latest = [...finished].sort((a, b) => b.finished.localeCompare(a.finished))[0] ?? null
  const thisYear = finished.filter(book => book.finished.startsWith(String(new Date().getFullYear())))
  const pagesRead = finished.reduce((sum, book) => sum + (book.pages ?? 0), 0)
  const count = (state: Book['status']) => records.filter(book => book.status === state).length
  const rowsOf = (wanted: string) => (wanted === 'all' ? shown : shown.filter(book => book.status === wanted))
  const inView = rowsOf(view)

  return (
    <TabPageBlock
      title="Library"
      description="Every book, and where each one stands."
      meta={records.length > 0 ? formatTabCountBlock(records.length, 'book') : undefined}
      // One primary action: the everyday verb.
      actions={[{ key: 'add', label: 'Add book', icon: Plus, primary: true, onClick: onAdd }]}
      toolbar={records.length > 6 ? <SearchFieldBlock value={query} onChange={setQuery} placeholder="Search books" /> : undefined}
      aside={records.length > 0 ? (
        <>
          <SummaryPanelBlock
            label="Read"
            value={formatTabCountBlock(finished.length, 'book')}
            note={latest ? `Latest: ${latest.title}, ${formatTabDayBlock(latest.finished)}` : 'Nothing finished yet'}
            rows={[
              { label: 'This year', value: thisYear.length },
              { label: 'Last 90 days', value: finished.filter(book => book.finished >= daysAgo(90)).length },
              { label: 'Pages read', value: pagesRead > 0 ? formatTabNumberBlock(pagesRead) : null, divided: true },
            ]}
          />
          <SummaryPanelBlock
            label="On the shelf"
            rows={[
              { label: 'Reading', value: count('reading') },
              { label: 'To read', value: count('to-read') },
            ]}
          />
        </>
      ) : undefined}
    >
      {/* One wrapper for loading / failed / unreadable files / nothing yet. */}
      <DataStateBlock
        status={status}
        error={error}
        onRetry={reload}
        unreadable={unreadable}
        onOpenFile={onOpenFile}
        isEmpty={records.length === 0}
        empty={(
          <EmptyStateBlock
            icon={BookOpen}
            title="No books yet"
            description="Add the one you are reading now. Each book becomes a note in your vault that you can also open and write in."
            action={{ label: 'Add book', icon: Plus, onClick: onAdd }}
          />
        )}
      >
        {/* Shows itself only once a book has a finished day. */}
        <MonthStripBlock
          title="When you finished them"
          note="by month"
          items={finished.map(book => ({
            key: book.id,
            day: book.finished,
            title: book.title,
            mark: <InitialMarkBlock name={book.title} size={22} />,
            onOpen: () => onOpenBook(book.id),
          }))}
        />
        <DataTableBlock
          rows={inView}
          rowKey={book => book.id}
          // The page has its own search over the books.
          tools={false}
          // Which books: a choice over the table's corner. The table draws it, the page gives the rows.
          views={{
            label: 'Which books',
            value: view,
            onChange: setView,
            rowsOf,
            options: [{ value: 'all', label: 'All', count: records.length }, ...BOOK_GROUPS.map(group => ({ value: group.id, label: group.label, count: count(group.id) }))],
          }}
          // Clicking a row opens the book's page. Everything else a row can do is in its menu.
          onRowClick={book => onOpenBook(book.id)}
          groups={view === 'all' ? BOOK_GROUPS : undefined}
          groupOf={book => book.status}
          groupName="Status"
          initialSort={{ key: 'title', direction: 'asc' }}
          columns={[
            {
              key: 'title',
              header: 'Book',
              cell: book => (
                <span className="flex items-center gap-2.5">
                  <InitialMarkBlock name={book.title} size={22} />
                  <TableCellBlock primary={<span className="font-semibold">{book.title}</span>} secondary={book.author || undefined} />
                </span>
              ),
              sortValue: book => book.title,
            },
            { key: 'tags', header: 'Tags', cell: book => book.tags.join(', '), hideOnPhone: true, sortValue: false },
            { key: 'pages', header: 'Pages', align: 'right', cell: book => (book.pages === null ? null : formatTabNumberBlock(book.pages)), sortValue: book => book.pages, hideOnPhone: true },
            {
              key: 'finished',
              header: 'Finished',
              cell: book => (book.finished ? <TableCellBlock primary={formatTabDayBlock(book.finished)} secondary={formatTabDayFromNowBlock(book.finished)} /> : null),
              sortValue: book => book.finished,
            },
            { key: 'updated', header: 'Last changed', cell: book => formatTabDayBlock(book.updated.slice(0, 10)), sortValue: book => book.updated, hideOnPhone: true },
          ]}
          rowActions={book => [
            { key: 'open', label: 'Open as a note', onClick: () => onOpenFile(book.path) },
            { key: 'remove', label: 'Remove', destructive: true, onClick: () => onRemove(book.id) },
          ]}
          empty={<EmptyStateBlock compact title={query.trim() ? `Nothing matches “${query}”` : 'No books here yet'} />}
        />
      </DataStateBlock>
    </TabPageBlock>
  )
}
