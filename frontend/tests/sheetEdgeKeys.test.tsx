// @vitest-environment jsdom
// The edge of a sheet or a pane, moved with the keys.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { useResizableSheetBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'
import SheetResizeHandleBlock from '@/components/lego_blocks/units/SheetResizeHandleBlock'

function Sheet({ edge }: { edge?: 'left' | 'right' }) {
  const { handle } = useResizableSheetBlock(`keys-${edge}`, 500, { edge })
  return <SheetResizeHandleBlock {...handle} edge={edge} />
}
const edgeAt = () => Number(screen.getByRole('separator').getAttribute('aria-valuenow'))
const press = (key: string) => fireEvent.keyDown(screen.getByRole('separator'), { key })

afterEach(() => { cleanup(); localStorage.clear() })

it('goes the way the arrow points, and Enter does what a double-click does', () => {
  render(<Sheet />)
  expect(screen.getByRole('separator').tabIndex).toBe(0)
  press('ArrowLeft')
  expect(edgeAt()).toBe(524)
  press('ArrowRight')
  press('ArrowRight')
  expect(edgeAt()).toBe(476)
  press('Enter')
  expect(edgeAt()).toBeGreaterThan(900)
})

it('a list at the left of a page grows to the right', () => {
  render(<Sheet edge="right" />)
  press('ArrowRight')
  expect(edgeAt()).toBe(524)
})
