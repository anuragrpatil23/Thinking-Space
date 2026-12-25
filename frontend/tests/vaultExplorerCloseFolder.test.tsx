// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'
import { setExplorerWayShownBlock } from '@/services/lego_blocks/units/explorerWaySettingBlock'

const LISTINGS: Record<string, { folders: string[]; files: string[] }> = {
  '': { folders: ['a'], files: [] },
  a: { folders: ['one', 'two'], files: [] },
  'a/one': { folders: [], files: ['x.md'] },
}

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

it.each([true, false])('steps out to the folder around it when a folder is closed; the way there is shown: %s', async (isShown) => {
  setExplorerWayShownBlock(isShown)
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
  expect(onTheWay()).toEqual(isShown ? ['a', 'a/one'] : ['a/one'])
  expect(container.querySelectorAll('.ltm-explorer-route-hook')).toHaveLength(isShown ? 1 : 0)
  expect(container.querySelectorAll('.ltm-explorer-picking-guide').length > 0).toBe(isShown)
  await click('a/one')
  expect(onTheWay()).toEqual(['a'])
  await click('a')
  expect(onTheWay()).toEqual([])
})
