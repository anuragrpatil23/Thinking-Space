import { useState } from 'react'
import {
  DateFieldBlock,
  FieldRowBlock,
  FormActionsBlock,
  NumberFieldBlock,
  SelectFieldBlock,
  SidePanelBlock,
  TagsFieldBlock,
  TextAreaFieldBlock,
  TextFieldBlock,
  toTabDayBlock,
  type TabActionBlock,
} from '@/components/kit'
import { BOOK_STATUSES, BOOK_STATUS_LABEL, type Book, type BookStatus } from './booksBlock'

// The form for one book, in a side panel. Its own file because a panel with a
// form is the part of a tab that grows; the orchestrator stays about the page.
//
// The pattern: the fields are local state while the person types, and nothing
// is saved until Save. (A single switch or a board move saves at once; a form
// with several fields does not, so a half-typed change is never written.)
export default function BookPanelBlock({
  book,
  startStatus,
  onClose,
  onSave,
  actions,
}: {
  /** The book being edited, or null for a new one. */
  book: Book | null
  startStatus: BookStatus
  onClose: () => void
  onSave: (values: { title: string; author: string; status: BookStatus; pages: number | null; finished: string | null; tags: string[]; body: string }) => Promise<void>
  actions: TabActionBlock[]
}) {
  const [title, setTitle] = useState(book?.title ?? '')
  const [author, setAuthor] = useState(book?.author ?? '')
  const [status, setStatus] = useState<BookStatus>(book?.status ?? startStatus)
  const [pages, setPages] = useState<number | null>(book?.pages ?? null)
  const [finished, setFinished] = useState<string | null>(book?.finished ?? null)
  const [tags, setTags] = useState<string[]>(book?.tags ?? [])
  const [body, setBody] = useState(book?.body ?? '')
  const [saving, setSaving] = useState(false)
  // The error appears only after a first try, not while the person is still typing.
  const [tried, setTried] = useState(false)
  const titleError = tried && !title.trim() ? 'A book needs a title.' : null

  const submit = async () => {
    setTried(true)
    if (!title.trim() || saving) return
    setSaving(true)
    await onSave({ title, author, status, pages, finished, tags, body })
    setSaving(false)
  }

  return (
    <SidePanelBlock
      panelKey="starter-reading-list-book"
      eyebrow={book ? 'Book' : 'New book'}
      title={book ? book.title : 'Add a book'}
      onClose={onClose}
      actions={actions}
      onSubmit={() => void submit()}
      footer={<FormActionsBlock submitLabel={book ? 'Save' : 'Add book'} onCancel={onClose} busy={saving} />}
    >
      <TextFieldBlock label="Title" value={title} onChange={setTitle} error={titleError} autoFocus={!book} />
      <TextFieldBlock label="Author" value={author} onChange={setAuthor} />
      <FieldRowBlock>
        <SelectFieldBlock
          label="Status"
          value={status}
          onChange={(next) => {
            setStatus(next)
            // A small kindness: finishing a book fills in today, which is nearly always right.
            if (next === 'done' && !finished) setFinished(toTabDayBlock())
          }}
          options={BOOK_STATUSES.map(value => ({ value, label: BOOK_STATUS_LABEL[value] }))}
        />
        <NumberFieldBlock label="Pages" value={pages} onChange={setPages} min={0} step={1} />
      </FieldRowBlock>
      {status === 'done' && <DateFieldBlock label="Finished" value={finished} onChange={setFinished} max={toTabDayBlock()} />}
      <TagsFieldBlock label="Tags" value={tags} onChange={setTags} />
      <TextAreaFieldBlock label="Notes" value={body} onChange={setBody} rows={5} hint="Saved as the note's text. Open as a note to write at length." />
    </SidePanelBlock>
  )
}
