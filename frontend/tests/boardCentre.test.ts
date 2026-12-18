// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { BOARD_CENTRE_EVENT_BLOCK, centreOnBoardBlock } from '@/components/lego_blocks/units/ui/boardCentreBlock'

describe('bringing a box to the middle of a board', () => {
  it('asks the canvas holding it, which moves instead of the page scrolling', () => {
    const canvas = document.createElement('div')
    const box = document.createElement('div')
    canvas.appendChild(box)
    document.body.appendChild(canvas)
    const asked = vi.fn((event: Event) => event.preventDefault())
    canvas.addEventListener(BOARD_CENTRE_EVENT_BLOCK, asked)
    box.scrollIntoView = vi.fn()
    centreOnBoardBlock(box)
    expect(asked).toHaveBeenCalledOnce()
    expect(box.scrollIntoView).not.toHaveBeenCalled()
    canvas.remove()
  })

  it('scrolls to it when no canvas holds it', () => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    box.scrollIntoView = vi.fn()
    centreOnBoardBlock(box)
    expect(box.scrollIntoView).toHaveBeenCalledWith({ block: 'center', inline: 'center', behavior: 'smooth' })
    box.remove()
  })
})
