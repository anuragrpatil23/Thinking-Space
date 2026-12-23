import type { LabelToneBlock } from '@/components/kit/UIKit'
import { defineTabCollectionOrch, tabField, type TabRecordBlock } from '@/components/kit/DataKit'

// How a book is stored, and the words and colours for its stored values.
// Declared once, here, and imported by the page and the panel.
//
// Each field is a line in the note's frontmatter. `title` and the note's text
// (`body`) come with every record and are not declared.
//
//   personal-tabs/starter-reading-list/books/dune-4f2a.md
//   ---
//   title: Dune
//   author: Frank Herbert
//   status: reading
//   pages: 612
//   tags: [sci-fi]
//   led_by: the-dispossessed-9k1x
//   ---
//   Notes about the book, as ordinary markdown.

export const BOOK_STATUSES = ['to-read', 'reading', 'done'] as const
export type BookStatus = (typeof BOOK_STATUSES)[number]

export const books = defineTabCollectionOrch({
  tab: 'starter-reading-list',
  name: 'books',
  fields: {
    author: tabField.text(),
    status: tabField.choice(BOOK_STATUSES),
    pages: tabField.number(),
    finished: tabField.date(),
    tags: tabField.list(),
    /** The id of the book that led to this one. A link between two records is just the other's id. */
    led_by: tabField.text(),
  },
})

export type Book = TabRecordBlock<typeof books.fields>

// Stored values are plain words that read well in the file ("to-read");
// what the person sees is said here.
export const BOOK_STATUS_LABEL: Record<BookStatus, string> = { 'to-read': 'To read', reading: 'Reading', done: 'Done' }
export const BOOK_STATUS_TONE: Record<BookStatus, LabelToneBlock> = { 'to-read': 'neutral', reading: 'info', done: 'good' }

/** Table and sidebar group headings, in the order a book moves through them. */
export const BOOK_GROUPS: Array<{ id: BookStatus; label: string; dot: 'sky' | 'zinc' | 'emerald'; hint: string }> = [
  { id: 'reading', label: 'Reading', dot: 'sky', hint: 'Books you are in the middle of' },
  { id: 'to-read', label: 'To read', dot: 'zinc', hint: 'Books waiting their turn' },
  { id: 'done', label: 'Done', dot: 'emerald', hint: 'Books you finished' },
]

/** The fill a book's box has on the Map, by where it stands. One fill, one meaning, everywhere. */
export const BOOK_STATUS_FILL: Record<BookStatus, 'cyan' | 'lavender' | 'mint'> = { reading: 'cyan', 'to-read': 'lavender', done: 'mint' }

/** The day a book is placed at on the Map: when it was finished, else when it was added. */
export function bookDay(book: Book): string {
  return book.finished ?? book.created.slice(0, 10)
}
