// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { BoardPageBlock, PagePanelBlock } from '@/components/kit/UIKit'
import { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'

afterEach(cleanup)

const page = <BoardPageBlock canvas={false} onBack={() => {}} backLabel="Back to all" title="A made-up thing">words</BoardPageBlock>

describe('PagePanelBlock', () => {
  it('gives the page inside its own way out in place of the back arrow', () => {
    const onClose = vi.fn(), onOpenFull = vi.fn()
    render(<PagePanelBlock label="Thing" panelKey="t" onClose={onClose} onOpenFull={onOpenFull}>{page}</PagePanelBlock>)
    expect(screen.queryByRole('button', { name: 'Back to all' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open full page' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onOpenFull).toHaveBeenCalledOnce()
    expect(onClose).toHaveBeenCalledOnce()
  })
  it('steps back to the page it was opened from', () => {
    const onBack = vi.fn()
    render(<PagePanelBlock label="Thing" panelKey="t" onClose={() => {}} onBack={onBack}>{page}</PagePanelBlock>)
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(onBack).toHaveBeenCalledOnce()
  })
  it('leaves the full page as it was', () => {
    render(page)
    expect(screen.getByRole('button', { name: 'Back to all' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
  })
})

describe('a sheet drawn in place', () => {
  const inPlace = <OverlaySurfaceBlock layer={50} onClose={() => {}} inPlace><p>file</p></OverlaySurfaceBlock>
  it('stays where it is written while nothing is open', () => {
    const { container } = render(inPlace)
    expect(container.textContent).toContain('file')
  })
  it('goes to the page\'s end when opened from a sheet, so it is not under it', () => {
    const sheet = <OverlaySurfaceBlock layer={121} onClose={() => {}}><p>sheet</p></OverlaySurfaceBlock>
    const { container, rerender } = render(<>{sheet}</>)
    rerender(<>{sheet}{inPlace}</>)
    expect(container.textContent).not.toContain('file')
    expect(document.body.textContent).toContain('file')
  })
})
