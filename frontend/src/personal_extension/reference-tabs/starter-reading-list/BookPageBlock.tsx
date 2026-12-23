import { FileText } from 'lucide-react'
import {
  ChipBadgeBlock, EmptyStateBlock, LoadingStateBlock, SummaryPanelBlock, TabPageBlock, TabSectionBlock,
  WorkspacePanelBlock, WorkspaceSegmentedBlock, formatTabDayBlock, formatTabNumberBlock, formatTabTimeAgoBlock,
  APP_ICONS, StateLineBlock,
} from '@/components/kit/UIKit'
import { MarkdownTextBlock } from '@/components/kit/DocumentKit'
import { BOOK_GROUPS, BOOK_STATUS_TONE, BOOK_STATUS_LABEL, type Book, type BookStatus } from './booksBlock'

// One book's own page. What it is and what you wrote about it are readable
// without a click; changing where it stands is one click, saved at once;
// everything else is Edit.

export default function BookPageBlock({
  book,
  loading,
  onEdit,
  onSetStatus,
  onOpenFile,
  onRemove,
  onBack,
}: {
  /** Null while loading, or when the book was removed (here or on another device). */
  book: Book | null
  loading: boolean
  onEdit: () => void
  onSetStatus: (status: BookStatus) => void
  onOpenFile: () => void
  onRemove: () => void
  onBack: () => void
}) {
  if (!book) {
    return (
      <TabPageBlock title={loading ? 'Opening the book…' : 'This book is gone'}>
        {loading ? <LoadingStateBlock rows={3} label="Opening the book" /> : (
          <EmptyStateBlock title="It is no longer in your library" description="It may have been removed here or on another device." action={{ label: 'Back to the library', icon: APP_ICONS.back, onClick: onBack }} />
        )}
      </TabPageBlock>
    )
  }
  return (
    <TabPageBlock
      title={book.title}
      description={book.author || 'No author yet'}
      meta={`Changed ${formatTabTimeAgoBlock(book.updated)}`}
      actions={[
        { key: 'edit', label: 'Edit', icon: APP_ICONS.edit, primary: true, onClick: onEdit },
        { key: 'open', label: 'Open as a note', icon: FileText, onClick: onOpenFile },
        { key: 'remove', label: 'Remove', icon: APP_ICONS.delete, destructive: true, onClick: onRemove },
      ]}
      // Where it stands is the one thing changed often, so it is one click, on the page, saved at once.
      // A choice between three things always in view is a segmented control, not a dropdown.
      toolbar={<WorkspaceSegmentedBlock ariaLabel="Status" value={book.status} onChange={onSetStatus} options={BOOK_GROUPS.map(group => ({ value: group.id, label: group.label }))} />}
      aside={(
        <SummaryPanelBlock
          label="About"
          rows={[
            { label: 'Status', value: <ChipBadgeBlock tone={BOOK_STATUS_TONE[book.status]}>{BOOK_STATUS_LABEL[book.status]}</ChipBadgeBlock> },
            { label: 'Pages', value: book.pages === null ? null : formatTabNumberBlock(book.pages) },
            { label: 'Finished', value: formatTabDayBlock(book.finished) },
            { label: 'Tags', value: book.tags.join(', ') },
            { label: 'Added', value: formatTabDayBlock(book.created.slice(0, 10)), divided: true },
          ]}
        />
      )}
    >
      <TabSectionBlock title="Notes">
        <WorkspacePanelBlock className="px-5 py-4">
          {book.body.trim() ? (
            <div className="text-reading leading-relaxed"><MarkdownTextBlock text={book.body} /></div>
          ) : (
            // A gap in the data shows as a gap, in words.
            <StateLineBlock inline kind="empty">No notes written yet. Edit to add a few lines, or open it as a note to write at length.</StateLineBlock>
          )}
        </WorkspacePanelBlock>
      </TabSectionBlock>
    </TabPageBlock>
  )
}
