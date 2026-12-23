// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { usePictureZoomBlock } from '@/components/lego_blocks/hooks/shared/usePictureZoomBlock'
import { PictureStageBlock, PictureZoomControlBlock } from '@/components/lego_blocks/units/ui/PictureStageBlock'

function Staged() {
  const zoom = usePictureZoomBlock()
  return <><PictureStageBlock zoom={zoom}><img alt="A plan" /></PictureStageBlock><PictureZoomControlBlock zoom={zoom} /></>
}
afterEach(cleanup)

it('offers zooming, but not on a tile of the Home canvas, which has the gestures itself', () => {
  const { unmount } = render(<Staged />)
  expect(screen.getByRole('group', { name: 'Zoom' })).toBeTruthy()
  unmount()
  render(<div data-canvas-tile="true"><Staged /></div>)
  expect(screen.queryByRole('group', { name: 'Zoom' })).toBeNull()
})
