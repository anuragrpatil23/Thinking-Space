// @vitest-environment jsdom
// Reading stays mounted behind the page a person goes on to. Every return to the app then read every highlight in
// the vault again (81 calls on an iPhone with 18 documents, 10 without it). docs/contracts/ENERGY.md.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import ReadingOrch from '@/components/orchestrators/ReadingOrch'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { loadReadingLibraryOrch } from '@/services/orchestrators/readingLibraryOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const FOLDER = 'reading/highlights'
const marked = (id: string, ...quotes: string[]) => JSON.stringify({
  v: 1,
  source: { id, kind: 'markdown', title: id, path: `notes/${id}.md` },
  marks: Object.fromEntries(quotes.map((quote, at) => [`m${at}`, { kind: 'text', style: 'highlight', color: 'yellow', loc: {}, quote, note: '', at: 1000 + at, upd: 1000 + at, del: 0 }])),
})
let vault: ReturnType<typeof createMemoryVaultFsBlock>
let asked: string[]
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vault = createMemoryVaultFsBlock({
    [`${FOLDER}/shore/aaaaaa.json`]: marked('shore', 'The shore moves every winter'),
    [`${FOLDER}/tides/aaaaaa.json`]: marked('tides', 'The moon pulls twice a day'),
  })
  asked = []
  const { read, listFileStats } = vault.fs
  vault.fs.read = (path) => { if (path.startsWith(FOLDER)) asked.push(path); return read(path) }
  vault.fs.listFileStats = (path) => { if (path.startsWith(FOLDER)) asked.push(path); return listFileStats!(path) }
  setVaultFSInstance(vault.fs)
})
afterEach(() => { cleanup(); resetVaultFSInstance(); vi.unstubAllGlobals() })

const page = (active: boolean) => (
  <MemoryRouter initialEntries={['/reading?view=highlights']}>
    <RouteActivityProviderBlock active={active}><ReadingOrch /></RouteActivityProviderBlock>
  </MemoryRouter>
)
const comeBack = () => act(async () => { document.dispatchEvent(new Event('visibilitychange')) })

it('behind another page it reads nothing at a return to the app, and what is new once it is shown', async () => {
  const { rerender } = render(page(true))
  await screen.findByText(/The shore moves/)
  rerender(page(false))
  await vault.fs.write(`${FOLDER}/tides/aaaaaa.json`, marked('tides', 'The moon pulls twice a day', 'Spring tides follow the full moon'))
  asked = []
  await comeBack()
  expect(asked).toEqual([])
  rerender(page(true))
  await waitFor(() => expect(screen.queryByText(/Spring tides/)).not.toBeNull())
})

it('another look reads only the files that changed', async () => {
  expect((await loadReadingLibraryOrch()).total).toBe(2)
  asked = []
  expect((await loadReadingLibraryOrch()).total).toBe(2)
  expect(asked.filter(path => path.endsWith('.json'))).toEqual([])
  await vault.fs.write(`${FOLDER}/tides/bbbbbb.json`, marked('tides', 'Neap tides are the small ones'))
  asked = []
  await loadReadingLibraryOrch()
  expect(asked.filter(path => path.endsWith('.json'))).toEqual([`${FOLDER}/tides/bbbbbb.json`])
})

it('a file iCloud has yet to bring, or a damaged one, is said to be unread and not that there is none', async () => {
  vault.files.delete(`${FOLDER}/tides/aaaaaa.json`)
  vault.files.set(`${FOLDER}/tides/.aaaaaa.json.icloud`, '')
  vault.files.set(`${FOLDER}/shore/aaaaaa.json`, '{ half')
  for (let look = 0; look < 2; look += 1) expect(await loadReadingLibraryOrch()).toMatchObject({ total: 0, unread: 2 })
})
