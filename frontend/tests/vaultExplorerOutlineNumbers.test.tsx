// @vitest-environment jsdom
// Number badges come from a folder's _map.md and, without one, only in the folder the person is
// in (numberedFolderBlock), and that only when Settings → Explorer turns it on (off by default).
// A saved state from before 2026-12 can still hold `compactNumbering: true`; it must load and be ignored.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'
import { EXPLORER_PERSISTENCE_PREFIX } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import { setExplorerNumbersShownBlock } from '@/services/lego_blocks/units/explorerNumbersSettingBlock'

const entry = (file: string) => ({ file })
const LISTINGS = {
  '': { folders: ['mapped', 'plain'], files: ['root.md'] },
  plain: { folders: [], files: ['a.md', 'b.md'] },
  mapped: {
    folders: [],
    files: ['_map.md', 'one.md', 'two.md', 'three.md', 'loose.md'],
    map: {
      sections: [
        { title: 'First', entries: [entry('two.md'), entry('one.md')] },
        { title: 'Second', entries: [entry('three.md')] },
      ],
      unmapped: ['loose.md'],
    },
  },
}

/** Each file row drawn, with its number badge (null when it shows an icon). */
async function rowsBlock(viewMode: 'compact' | 'tree', selectedFolderPath?: string) {
  const saved = JSON.stringify({ expandedPaths: ['', 'mapped', 'plain'], viewMode, compactNumbering: true, selectedFolderPath })
  window.localStorage.setItem(`${EXPLORER_PERSISTENCE_PREFIX}:numbers-test`, saved)
  const { container } = render(
    <VaultExplorerBlock
      persistenceKey="numbers-test"
      loadEntries={async path => LISTINGS[path as keyof typeof LISTINGS]}
      onOpenFile={() => undefined}
    />,
  )
  await waitFor(() => expect(container.querySelectorAll('.ltm-explorer-file-row')).toHaveLength(8))
  return [...container.querySelectorAll('.ltm-explorer-file-row')].map(row => [
    row.getAttribute('data-path'),
    row.querySelector('.ltm-explorer-number')?.textContent ?? null,
  ])
}

describe('explorer number badges', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(cleanup)

  it.each(['compact', 'tree'] as const)('shows only _map.md numbers in the %s view, whatever the old saved option says', async viewMode => {
    expect(await rowsBlock(viewMode)).toEqual([
      ['mapped/_map.md', null],
      ['mapped/two.md', '1'],
      ['mapped/one.md', '2'],
      ['mapped/three.md', '1'],
      ['mapped/loose.md', null],
      ['plain/a.md', null],
      ['plain/b.md', null],
      ['root.md', null],
    ])
  })

  it.each(['compact', 'tree'] as const)('leaves the folder someone is in unnumbered by default, in the %s view', async viewMode => {
    expect((await rowsBlock(viewMode, 'plain')).filter(([path]) => path?.startsWith('plain/'))).toEqual([
      ['plain/a.md', null],
      ['plain/b.md', null],
    ])
  })

  it.each(['compact', 'tree'] as const)('also numbers the folder someone is in when Settings turns it on, in the %s view', async viewMode => {
    setExplorerNumbersShownBlock(true)
    expect(await rowsBlock(viewMode, 'plain')).toEqual([
      ['mapped/_map.md', null],
      ['mapped/two.md', '1'],
      ['mapped/one.md', '2'],
      ['mapped/three.md', '1'],
      ['mapped/loose.md', null],
      ['plain/a.md', '1'],
      ['plain/b.md', '2'],
      ['root.md', null],
    ])
  })
})
