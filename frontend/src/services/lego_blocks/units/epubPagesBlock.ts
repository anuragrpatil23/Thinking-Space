import { flattenTocBlock } from '@/services/lego_blocks/units/epubContentsBlock'
import type { FoliateRelocateDetail, FoliateTocItem } from '@/vendor/foliate-js/view.js'

/* The page numbers of an EPUB, which has no pages of its own. A book that
   lists its printed edition's pages is numbered by them; any other by equal
   lengths of its text (foliate's locations). Either way the number belongs to
   the place in the book, so it is the same on every device and at every text size. */

export interface EpubPageBlock {
  /** As printed: "xii" is a page too. */
  label: string
  number: number
  /** 0 while it is not known. */
  total: number
}

export type EpubPageTargetBlock = { href: string } | { fraction: number }

export interface EpubPagesBlock {
  at: (detail: FoliateRelocateDetail) => EpubPageBlock
  /** Where a typed page is, and the page that is: the nearest one before it when the book skips it. */
  find: (page: number, total: number) => { label: string; target: EpubPageTargetBlock }
}

export const EPUB_NO_PAGE_BLOCK: EpubPageBlock = { label: '', number: 0, total: 0 }

const PLAIN_NUMBER_BLOCK = /^\d+$/

export function epubPagesBlock(pageList: readonly FoliateTocItem[] | undefined): EpubPagesBlock {
  const printed = flattenTocBlock(pageList)
  const numbered = printed
    .filter((page) => PLAIN_NUMBER_BLOCK.test(page.label))
    .map((page) => ({ label: page.label, href: page.href, number: Number(page.label) }))
  const last = numbered.reduce((most, page) => Math.max(most, page.number), 0)

  if (last > 0) {
    return {
      at: (detail) => {
        const label = detail.pageItem?.label?.trim() || printed[0].label
        return { label, number: PLAIN_NUMBER_BLOCK.test(label) ? Number(label) : 0, total: last }
      },
      find: (page) => {
        const before = numbered.filter((each) => each.number <= page)
        const found = before.reduce((best, each) => (each.number > best.number ? each : best), before[0] ?? numbered[0])
        return { label: found.label, target: { href: found.href } }
      },
    }
  }
  return {
    at: ({ location, fraction }) => {
      if (!location?.total) return EPUB_NO_PAGE_BLOCK
      const { current, total } = location
      /* The screen that ends the book is its last page, though it began on the one before. */
      const number = (fraction ?? 0) >= 1 ? total : Math.min(current + 1, total)
      return { label: String(number), number, total }
    },
    /* The middle of the page: its first letter could round into the one before. */
    find: (page, total) => ({ label: String(page), target: { fraction: (page - 0.5) / total } }),
  }
}
