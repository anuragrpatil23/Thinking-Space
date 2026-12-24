// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ZoomCornerBlock } from '@/components/lego_blocks/units/ui/ZoomCornerBlock'
import { dateCellStyleBlock } from '@/components/lego_blocks/units/ui/markdownTableBlock'
import { fitClearOfCornerBlock, placeClearOfCornerBlock } from '@/services/lego_blocks/units/zoomCornerFitBlock'

const view = { w: 1100, h: 800 }
const corner = { map: { w: 120, h: 120 }, controls: 230 }
const placed = (content: { w: number; h: number }, place = { scale: 1, x: 100, y: 8 }) => placeClearOfCornerBlock({ view, content, corner, margin: 32, place, minScale: 0.7 })
/** What stands in the corner: the map over the row of controls. */
const covered = (content: { w: number; h: number }, at: { scale: number; x: number; y: number }) => {
  const right = at.x + content.w * at.scale
  const bottom = at.y + content.h * at.scale
  return (right > view.w - 16 - 132 && bottom > view.h - 16 - 42 - 8 - 132) || (right > view.w - 16 - 230 && bottom > view.h - 16 - 42)
}

describe('nothing opens under the zoom corner', () => {
  it('leaves a board that is clear of it where it was', () => {
    expect(placed({ w: 600, h: 900 })).toEqual({ scale: 1, x: 100, y: 8 })
    expect(placed({ w: 980, h: 400 })).toEqual({ scale: 1, x: 100, y: 8 })
  })

  it('moves one that would lie under it, before making it smaller', () => {
    const content = { w: 860, h: 640 }
    const at = placed(content, { scale: 1, x: 120, y: 8 })
    expect(at.scale).toBe(1)
    expect(at.x).toBeLessThan(120)
    expect(covered(content, at)).toBe(false)
  })

  it('moves a tall one that goes on below the window, at its size', () => {
    const at = placed({ w: 760, h: 3000 })
    expect(at).toEqual({ scale: 1, x: 1100 - 24 - 230 - 760, y: 8 })
  })

  it('makes a wide one smaller, and leaves one too large to be seen whole', () => {
    const content = { w: 1050, h: 700 }
    const at = placed(content)
    expect(at.scale).toBeGreaterThanOrEqual(0.7)
    expect(at.scale).toBeLessThan(1)
    expect(covered(content, at)).toBe(false)
    expect(placed({ w: 3000, h: 2000 })).toEqual({ scale: 1, x: 100, y: 8 })
  })

  it('shows a whole drawing beside it, and never larger than it was drawn', () => {
    for (const content of [{ w: 200, h: 100 }, { w: 2000, h: 300 }, { w: 300, h: 2000 }, { w: 1500, h: 1100 }]) {
      const at = fitClearOfCornerBlock({ view, content, corner, margin: 24, maxScale: 1 })
      expect(at.scale).toBeLessThanOrEqual(1)
      expect(covered(content, at)).toBe(false)
    }
  })
})

describe('the zoom corner', () => {
  afterEach(cleanup)
  it('zooms, goes back, and goes quiet at its bounds', () => {
    const onZoomIn = vi.fn()
    const onReset = vi.fn()
    render(<ZoomCornerBlock scale={2} minScale={0.5} maxScale={2} onZoomIn={onZoomIn} onZoomOut={vi.fn()} onReset={onReset} map={<i>map</i>} />)
    expect((screen.getByRole('button', { name: 'Zoom in' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Zoom out' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByText('200%'))
    expect(onReset).toHaveBeenCalledOnce()
    expect(screen.getByText('map')).toBeTruthy()
  })
})

it('keeps a date on one line in a table cell, and lets other words wrap', () => {
  expect(dateCellStyleBlock('2026-10-31')).toEqual({ whiteSpace: 'nowrap' })
  expect(dateCellStyleBlock(['31/10/2026'])).toEqual({ whiteSpace: 'nowrap' })
  expect(dateCellStyleBlock('2026-10-31, after rain')).toBeUndefined()
  expect(dateCellStyleBlock('checked twice')).toBeUndefined()
})
