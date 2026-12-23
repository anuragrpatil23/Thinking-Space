import type { TabFindBlock } from '@/components/kit/UIKit'
import { loadTabRecordsOrch } from '@/components/kit/DataKit'
import { books, BOOK_STATUS_LABEL } from './booksBlock'

/** The books for ⌘K: typing part of a title, an author, a tag or a note opens the book's own page. */
export default async function findBooksOrch(): Promise<TabFindBlock> {
  const { records } = await loadTabRecordsOrch(books)
  return {
    items: records.map(book => ({
      title: book.title,
      description: [book.author, book.status && BOOK_STATUS_LABEL[book.status]].filter(Boolean).join(' · '),
      text: [...(book.tags ?? []), book.body].join('\n'),
      at: book.updated,
      place: { kind: 'book', id: book.id },
    })),
    recordFolders: [books.folder],
  }
}
