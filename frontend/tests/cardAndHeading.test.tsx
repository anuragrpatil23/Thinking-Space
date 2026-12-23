// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HeadingBlock, InfoCardBlock, WorkspacePanelBlock } from '@/components/kit/UIKit'

afterEach(cleanup)

describe('the one card (docs/contracts/UI-STYLES.md, "Cards")', () => {
  it('is only a frame until it can be pressed', () => {
    render(<WorkspacePanelBlock aria-label="frame">x</WorkspacePanelBlock>)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByLabelText('frame').className).not.toContain('hover:')
  })

  it('is a button that says it is the open one', () => {
    const open = vi.fn()
    render(<WorkspacePanelBlock onClick={open} picked>Topic</WorkspacePanelBlock>)
    const card = screen.getByRole('button', { name: 'Topic' })
    fireEvent.click(card)
    expect(open).toHaveBeenCalledOnce()
    expect(card.getAttribute('aria-current')).toBe('true')
    // Picked and focused are told apart: an edge on the card, a ring off it. A hover does not hide the edge.
    expect(card.className).toContain('shadow-card-picked')
    expect(card.className).toContain('focus-visible:ring-offset-2')
    expect(card.className).not.toContain('hover:shadow')
  })

  it('has the same states when it is an InfoCardBlock', () => {
    render(<InfoCardBlock title="Fern" selected onClick={() => {}} />)
    expect(screen.getByRole('button').className).toContain('shadow-card-picked')
  })
})

describe('HeadingBlock', () => {
  it('has the element of its level, and nothing in its name but its words', () => {
    render(<><HeadingBlock level="page">Plants</HeadingBlock><HeadingBlock level="section" trailing={<span>3</span>}>Thirsty</HeadingBlock></>)
    expect(screen.getByRole('heading', { level: 1, name: 'Plants' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Thirsty' })).toBeTruthy()
  })
})
