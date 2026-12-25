import { expect, it, vi } from 'vitest'
import { answerNewNoteBlock, askForNewNoteBlock, TODAYS_NOTE_BLOCK } from '@/services/lego_blocks/units/newNoteRequestBlock'

it('a new note asked for before the page was there is started once, when it comes', () => {
  const start = vi.fn()
  askForNewNoteBlock()
  const leave = answerNewNoteBlock(start)
  expect(start).toHaveBeenCalledTimes(1)
  askForNewNoteBlock()
  expect(start).toHaveBeenCalledTimes(2)
  leave()
  answerNewNoteBlock(start)()
  expect(start).toHaveBeenCalledTimes(2)
  askForNewNoteBlock('Projects/Garden')
  leave()
  answerNewNoteBlock(start)()
  expect(start.mock.calls).toEqual([[null], [null], ['Projects/Garden']])
})

it("today's note asked for before the page was there is handed on as that, not as a new note", () => {
  const start = vi.fn()
  askForNewNoteBlock(TODAYS_NOTE_BLOCK)
  answerNewNoteBlock(start)()
  expect(start.mock.calls).toEqual([[TODAYS_NOTE_BLOCK]])
})
