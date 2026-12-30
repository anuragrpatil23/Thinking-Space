// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import {
  createEpubPagesBlock,
  readEpubPageCountBlock,
  writeEpubPageCountBlock,
  type EpubPageCountBlock,
} from '@/services/lego_blocks/units/epubPagesBlock'

/* A cover, chapters set unevenly, a note outside the reading order, an end. */
const SIZES = [500, 30000, 90000, null, 40000, 2000]
const SCREENS = [1, 12, 20, 1, 31, 2]
const book = (pagesPerScreen: 1 | 2 = 1, count: EpubPageCountBlock = { layout: 'a', screens: {}, before: {} }) =>
  ({ count, pages: createEpubPagesBlock({ sections: SIZES, count, pagesPerScreen, usualPageSize: 2000 }) })
const show = (pages: ReturnType<typeof book>['pages'], section: number, screen: number) => pages.at({ section, screen, screens: SCREENS[section] })
const everyScreen = [0, 1, 2, 4, 5].flatMap((section) => Array.from({ length: SCREENS[section] }, (_, n) => [section, n + 1] as const))

it('moves by one with every turn, through chapters of any length, and ends on the last page', () => {
  const { pages } = book()
  const shown = everyScreen.map(([section, screen]) => show(pages, section, screen))
  expect(shown.map((page) => page.number)).toEqual(everyScreen.map((_, n) => n + 1))
  expect(shown[shown.length - 1]).toEqual({ label: '66', number: 66, total: 66 })
})

it('moves by one going back too, from a place in the middle that had to be guessed', () => {
  const { pages } = book()
  const back = everyScreen.slice(13, 50).reverse().map(([section, screen]) => show(pages, section, screen).number)
  for (let n = 1; n < back.length; n += 1) expect(back[n - 1] - back[n]).toBe(1)
})

it('counts two pages to a screen where the book lies open', () => {
  const { pages } = book(2)
  expect(show(pages, 0, 1).label).toBe('1–2')
  expect(show(pages, 1, 1).label).toBe('3–4')
  expect(show(pages, 1, 2).label).toBe('5–6')
})

it('keeps the last page through the blank one the engine passes at the end of a chapter', () => {
  const { pages } = book()
  show(pages, 0, 1)
  expect(show(pages, 1, 13).number).toBe(13)
  expect(show(pages, 2, 0).number).toBe(14)
})

it('leads to a typed page, and says its number there', () => {
  for (const perScreen of [1, 2] as const) {
    const { pages } = book(perScreen)
    const { total } = show(pages, 0, 1)
    for (const page of [1, 7, 30, total]) {
      const { section, anchor } = pages.find(page)
      const landed = { section, screen: Math.round(anchor * (SCREENS[section] - 1)) + 1, screens: SCREENS[section] }
      pages.settle(page, landed)
      const at = pages.at(landed)
      expect([at.number, at.number + perScreen - 1]).toContain(page)
      expect(at.total).toBeGreaterThanOrEqual(page)
    }
  }
})

it('counts again when the open section turns out longer, before the reader has moved', () => {
  const { pages } = book()
  const early = pages.at({ section: 2, screen: 1, screens: 1 })
  const late = pages.at({ section: 2, screen: 5, screens: 60 })
  /* A cover and 30,000 letters lie before it: some twenty pages, not the few they seemed at first. */
  expect(early.number).toBeLessThan(10)
  expect(late.number - 5).toBeGreaterThan(14)
  expect(late.number - 5).toBeLessThan(26)
})

beforeEach(() => window.localStorage.clear())

it('opens at the number it was left at, in the same layout only', () => {
  const first = book()
  show(first.pages, 4, 3)
  const left = show(first.pages, 5, 1)
  writeEpubPageCountBlock('Books/a.epub', first.count)
  expect(show(book(1, readEpubPageCountBlock('Books/a.epub', 'a')).pages, 5, 1)).toEqual(left)
  expect(readEpubPageCountBlock('Books/a.epub', 'b')).toEqual({ layout: 'b', screens: {}, before: {} })
  for (let n = 0; n < 25; n += 1) writeEpubPageCountBlock(`Books/${n}.epub`, first.count)
  expect(readEpubPageCountBlock('Books/a.epub', 'a').screens).toEqual({})
})
