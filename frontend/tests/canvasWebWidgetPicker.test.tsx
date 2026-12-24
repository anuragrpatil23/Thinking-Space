// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

// A web card for the canvas: choose a site, drag the part of it to keep.

vi.mock('@/services/orchestrators/webSiteOrch', () => ({ onWebSitesChangedOrch: () => () => {}, readWebSitesOrThrowOrch: async () => ({ bookmarks: [{ id: 'tides', name: 'Tides', url: 'https://tides.example' }] }) }))
vi.mock('@/components/lego_blocks/integrations/UrlDocumentBlock', () => ({ default: ({ url }: { url: string }) => <p>{`page ${url}`}</p> }))
const { default: CanvasWebWidgetPickerBlock } = await import('@/components/lego_blocks/integrations/CanvasWebWidgetPickerBlock')

afterEach(cleanup)

it('takes the rectangle dragged, not a stray click', async () => {
  Element.prototype.setPointerCapture = () => {}
  const onPick = vi.fn(), onClose = vi.fn()
  render(<CanvasWebWidgetPickerBlock onPick={onPick} onClose={onClose} />)
  fireEvent.click(await screen.findByText('Tides'))
  const sheet = () => screen.getByText('page https://tides.example').nextElementSibling!
  const drag = (x: number, y: number) => {
    fireEvent(sheet(), new MouseEvent('pointerdown', { bubbles: true, clientX: 200, clientY: 100 }))
    fireEvent(sheet(), new MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y }))
    fireEvent(sheet(), new MouseEvent('pointerup', { bubbles: true }))
  }
  drag(210, 105)
  expect(onPick).not.toHaveBeenCalled()
  drag(50, 20)
  expect(onPick).toHaveBeenCalledWith({ siteId: 'tides', region: { x: 50, y: 20, w: 150, h: 80 }, pageWidth: 1100 })
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByText('Add widget — pick a site')).toBeTruthy()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(onClose).toHaveBeenCalledTimes(1)
})
