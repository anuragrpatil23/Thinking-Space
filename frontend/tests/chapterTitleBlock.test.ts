import { expect, it } from 'vitest'
import { splitChapterTitleBlock } from '../src/services/lego_blocks/units/chapterTitleBlock'

it.each([
  ['CHAPTER FOUR: Printer: Philadelphia, 1726–1732', '4', 'Printer: Philadelphia, 1726–1732'],
  ['Chapter Twenty-One: The End', '21', 'The End'],
  ['Chapter 3: Trust', '3', 'Trust'],
  ['3. All Happy Companies', '3', 'All Happy Companies'],
  ['Chapter IV. Home', 'IV', 'Home'],
])('%s', (label, number, title) => {
  expect(splitChapterTitleBlock(label)).toEqual({ number, title })
})

it.each(['Prologue', 'Chapter Four', 'Chapter Notes: Sources', '1984', '1914-1918 in Letters'])('leaves %s whole', (label) => {
  expect(splitChapterTitleBlock(label)).toEqual({ number: null, title: label })
})
