// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SidePanelBlock, WorkspaceWidePanelBlock } from '@/components/kit/UIKit'
import { STORAGE_KEYS } from '@/services/orchestrators/storageOrch'

/** The handle stands on the panel's edge, 4px in: jsdom does not keep a `min(…)` width. */
const widths = () => screen.getAllByRole('separator').map(handle => parseInt(handle.style.right) + 4)
const nothing = () => undefined

beforeEach(() => { localStorage.clear(); window.innerWidth = 1440 })
afterEach(cleanup)

describe('the wide side panel', () => {
  it('opens as wide as the wide panel always did, and no wider than the window allows', () => {
    const { unmount } = render(<SidePanelBlock wide panelKey="row" title="Tomatoes" onClose={nothing}>Words</SidePanelBlock>)
    expect(widths()).toEqual([1180])
    unmount()
    window.innerWidth = 1000
    render(<SidePanelBlock wide panelKey="row" title="Tomatoes" onClose={nothing}>Words</SidePanelBlock>)
    expect(widths()).toEqual([940])
  })

  it('and the narrow one under the same key each remember their own width', () => {
    localStorage.setItem(`${STORAGE_KEYS.sheetWidthPrefix}personal-tab:row`, '500')
    localStorage.setItem(`${STORAGE_KEYS.sheetWidthPrefix}personal-tab:row:wide`, '900')
    render(<>
      <SidePanelBlock panelKey="row" title="Edit" onClose={nothing}>Words</SidePanelBlock>
      <SidePanelBlock wide panelKey="row" title="Look" onClose={nothing}>Words</SidePanelBlock>
    </>)
    expect(widths()).toEqual([500, 900])
  })

  it('answers to its older name', () => {
    render(<WorkspaceWidePanelBlock title="The brief" subtitle="#12" onClose={nothing}>Words</WorkspaceWidePanelBlock>)
    expect(widths()).toEqual([1180])
    expect(screen.getByText('#12')).toBeTruthy()
  })
})
