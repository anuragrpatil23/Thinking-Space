// @vitest-environment jsdom
// Number badges in the explorer come from a folder's _map.md and from nowhere else. A saved
// state from before 2026-12 can still hold `compactNumbering: true`; it must load and be ignored.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'
import { EXPLORER_PERSISTENCE_PREFIX } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'

const entry = (file: string) => ({ file, description: '' })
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
      descriptions: {},
    },
  },
}

/** Each file row drawn, with its number badge (null when it shows an icon). */
async function rowsBlock(viewMode: 'compact' | 'tree') {
  const saved = JSON.stringify({ expandedPaths: ['', 'mapped', 'plain'], viewMode, compactNumbering: true })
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
    row.querySelector('.ltm-explorer-file-index')?.textContent ?? null,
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
})
