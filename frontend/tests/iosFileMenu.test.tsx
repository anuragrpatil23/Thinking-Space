// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { explorerRowMenuEntriesBlock } from '@/components/lego_blocks/units/explorerRowMenuBlock'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { acquireNativeChromeImmersionBlock } from '@/services/lego_blocks/units/nativeChromeImmersionBlock'
import { overlayInsetsBlock } from '@/services/lego_blocks/units/placeOverlayBlock'
import { shownFileNameBlock, typedFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'

afterEach(() => { cleanup(); document.documentElement.removeAttribute('data-ltm-ios-phone'); document.documentElement.removeAttribute('style') })

describe('a row held on the iPhone and iPad', () => {
  const nothing = { runContextAction: async () => {}, beginInlineRename: () => {} }
  const keys = (kind: 'file' | 'folder', ios?: boolean) => explorerRowMenuEntriesBlock({ x: 0, y: 0, path: 'a/b.md', kind }, nothing, ios).map(entry => entry.key)

  it('offers a few things about the row, Delete last', () => {
    for (const kind of ['file', 'folder'] as const) {
      const rows = keys(kind, true)
      expect(rows.filter(key => !key.startsWith('sep')).length).toBeLessThanOrEqual(7)
      expect(rows[rows.length - 1]).toBe('delete')
      expect(rows).not.toContain('finder')
      expect(rows).not.toContain('copy-path')
    }
  })

  it('leaves the Mac its whole menu', () => {
    expect(keys('file')).toEqual(['new-folder', 'new-file', 'new-csv', 'new-drawing', 'add-link', 'copy-path', 'rename', 'sep1', 'open-tab', 'open-ruled-notebook', 'duplicate', 'show-in-graph', 'finder', 'sep2', 'delete'])
  })

  it('takes a press, and not the finger that lifts after it opened the menu', () => {
    const onClick = vi.fn()
    const onClose = vi.fn()
    render(<ContextMenuBlock entries={[{ key: 'new', label: 'New drawing', onClick }]} position={{ x: 5, y: 5 }} onClose={onClose} />)
    const row = screen.getByText('New drawing')
    fireEvent.click(row, { detail: 1 })
    expect(onClick).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.pointerDown(row)
    fireEvent.click(row, { detail: 1 })
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('ends above the iPhone’s dock, and takes that room when the dock is away', () => {
    document.documentElement.style.setProperty('--safe-area-inset-bottom', '34px') // as the shell writes it
    expect(overlayInsetsBlock().bottom).toBe(34)
    document.documentElement.setAttribute('data-ltm-ios-phone', 'true')
    expect(overlayInsetsBlock().bottom).toBe(34 + 64 + 8)
    const release = acquireNativeChromeImmersionBlock()
    expect(overlayInsetsBlock().bottom).toBe(34)
    release()
  })
})

it('a shown name goes without an ending its icon says already', () => {
  const shown = { 'Garden plan.md': 'Garden plan', 'Map.excalidraw.md': 'Map', 'A year.epub': 'A year', 'Shore.PDF': 'Shore', 'costs.csv': 'costs.csv', 'v1.2 notes.md': 'v1.2 notes', '.md': '.md', README: 'README' }
  for (const [name, said] of Object.entries(shown)) expect(shownFileNameBlock(name)).toBe(said)
})

it('a name typed without the ending keeps it, and is not given it twice', () => {
  expect(typedFileNameBlock(' Spring plan ', 'Garden plan.md')).toBe('Spring plan.md')
  expect(typedFileNameBlock('Spring plan.md', 'Garden plan.md')).toBe('Spring plan.md')
  expect(typedFileNameBlock('Map', 'Old.excalidraw.md')).toBe('Map.excalidraw.md')
  expect(typedFileNameBlock('b.csv', 'a.csv')).toBe('b.csv')
  expect(typedFileNameBlock('  ', 'a.md')).toBe('')
})
