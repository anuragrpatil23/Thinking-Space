// @vitest-environment jsdom
// The board as a feed, on the phone's Home: it is kept while another page is in front.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import HomeBoardFeedBlock from '@/components/lego_blocks/integrations/HomeBoardFeedBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { HOME_CANVAS_PATH } from '@/services/lego_blocks/integrations/homeCanvasStorageBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const board = (...texts: string[]) => JSON.stringify({ version: 1, tiles: texts.map((text, at) => ({ id: `t${at}`, type: 'post-it', x: 0, y: 0, w: 200, h: 200, text, color: 'yellow', locked: true })) })
let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  resetVaultFSInstance()
  vault = createMemoryVaultFsBlock({ [HOME_CANVAS_PATH]: board('milk') })
  setVaultFSInstance(vault.fs)
})
afterEach(() => { cleanup(); resetVaultFSInstance(); vi.unstubAllGlobals() })
const show = () => render(<MemoryRouter><HomeBoardFeedBlock surface="page" /></MemoryRouter>)
const comeBack = () => act(async () => { document.dispatchEvent(new Event('visibilitychange')) })

it('shows what the Mac wrote on the board since, when the person comes back', async () => {
  show()
  await screen.findByText('milk')
  vault.files.set(HOME_CANVAS_PATH, board('milk', 'bread'))
  await comeBack()
  await waitFor(() => expect(screen.queryByText('bread')).not.toBeNull())
})

it('says so when the board cannot be read, and shows it once it can', async () => {
  const { read } = vault.fs
  vault.fs.read = async () => { throw new Error('not downloaded yet') }
  show()
  await screen.findByText(/could not be read/)
  vault.fs.read = read
  await comeBack()
  await screen.findByText('milk')
  expect(screen.queryByText(/could not be read/)).toBeNull()
})
