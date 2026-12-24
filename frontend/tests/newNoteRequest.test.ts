import { expect, it, vi } from 'vitest'
import { answerNewNoteBlock, askForNewNoteBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'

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
})
