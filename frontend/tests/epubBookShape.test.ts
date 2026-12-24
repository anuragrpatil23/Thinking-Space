import { expect, it } from 'vitest'
import { epubBookShapeBlock } from '@/services/lego_blocks/units/epubBookShapeBlock'
import { flattenTocBlock } from '@/services/lego_blocks/units/epubContentsBlock'

it('opens at two pages only in a wide window that is clearly landscape', () => {
  expect(epubBookShapeBlock({ width: 1400, height: 800, paged: true })).toEqual({ spread: true, bookWidth: 1200 })
  expect(epubBookShapeBlock({ width: 2000, height: 1200, paged: true })).toEqual({ spread: true, bookWidth: 1280 })
  expect(epubBookShapeBlock({ width: 899, height: 500, paged: true }).spread).toBe(false)
  expect(epubBookShapeBlock({ width: 1000, height: 900, paged: true })).toEqual({ spread: false, bookWidth: 720 })
})

it('gives a single page the shape of a page, but not on a phone on its side, and caps a scrolled book', () => {
  expect(epubBookShapeBlock({ width: 600, height: 1000, paged: true }).bookWidth).toBe(600)
  expect(epubBookShapeBlock({ width: 700, height: 300, paged: true }).bookWidth).toBe(700)
  expect(epubBookShapeBlock({ width: 1400, height: 800, paged: false })).toEqual({ spread: false, bookWidth: 720 })
})

it('lists the contents with their depth, and a part without an address only through its chapters', () => {
  const toc = [{ label: ' Part 1 ', href: '', subitems: [{ label: 'Ferns', href: 'a' }, { label: '', href: 'b' }] }] as unknown as Parameters<typeof flattenTocBlock>[0]
  expect(flattenTocBlock(toc)).toEqual([{ label: 'Ferns', href: 'a', depth: 1 }, { label: 'Untitled', href: 'b', depth: 1 }])
})
