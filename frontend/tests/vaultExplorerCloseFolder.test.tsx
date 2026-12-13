// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'

const LISTINGS: Record<string, { folders: string[]; files: string[] }> = {
  '': { folders: ['a'], files: [] },
  a: { folders: ['one', 'two'], files: [] },
  'a/one': { folders: [], files: ['x.md'] },
}

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

it('steps out to the folder around it when a folder is closed', async () => {
  const { container } = render(
    <VaultExplorerBlock loadEntries={async path => LISTINGS[path]} onOpenFile={() => undefined} />,
  )
  const row = (path: string) => container.querySelector(`.ltm-explorer-folder-row[data-path="${path}"]`)
  const onTheWay = () => [...container.querySelectorAll('.ltm-explorer-folder-row[data-selected]')].map(el => el.getAttribute('data-path'))
  const click = async (path: string) => {
    await waitFor(() => expect(row(path)).not.toBeNull())
    fireEvent.click(row(path)!)
  }

  await click('a')
  await click('a/one')
  expect(onTheWay()).toEqual(['a', 'a/one'])
  await click('a/one')
  expect(onTheWay()).toEqual(['a'])
  await click('a')
  expect(onTheWay()).toEqual([])
})
