// @vitest-environment jsdom
// A table that something else writes while it is open: an agent, Numbers, another device.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const heard = vi.hoisted(() => new Set<(change: { kind: string; relPath: string }) => void>())
vi.mock('@/services/lego_blocks/integrations/vaultExternalChangeBlock', async (original) => ({
  ...await original<object>(),
  subscribeExternalVaultChangesBlock: (listener: (change: { kind: string; relPath: string }) => void) => { heard.add(listener); return () => heard.delete(listener) },
}))
const { useTableFileBlock } = await import('@/components/lego_blocks/hooks/shared/useTableFileBlock')

const PATH = 'tables/a.csv'
let vault: ReturnType<typeof createMemoryVaultFsBlock>
const wait = (ms: number) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
const tell = () => act(() => heard.forEach(listener => listener({ kind: 'change', relPath: PATH })))
const refresh = () => act(() => dispatchGlobalSyncRefreshBlock({ source: 'topbar', requestedAt: 0, vaultSyncAttempted: true, vaultSyncSucceeded: true }))
const comeBack = () => act(() => { document.dispatchEvent(new Event('visibilitychange')) })
async function open(mode: 'view' | 'edit') {
  const view = renderHook(() => useTableFileBlock({ path: PATH, initialMode: mode }))
  await waitFor(() => expect(view.result.current.loading).toBe(false))
  return view.result
}
const shown = (table: { draft: unknown; document: unknown }) => [JSON.stringify(table.document), JSON.stringify(table.draft)]

beforeEach(() => {
  localStorage.clear()
  vault = createMemoryVaultFsBlock({ [PATH]: 'old,b\n' })
  setVaultFSInstance(vault.fs)
})
afterEach(() => { cleanup(); resetVaultFSInstance() })

it.each([['told by the folder', tell], ['by Refresh', refresh], ['on coming back to the app (iPhone, iPad)', comeBack]])('shows what is in it now, %s', async (_how, how) => {
  const table = await open('view')
  await vault.fs.write(PATH, 'agent,b\n')
  how()
  await wait(400)
  for (const text of shown(table.current)) expect(text).toContain('agent')
})

it('keeps typed cells and the other text, until the person chooses', async () => {
  const table = await open('edit')
  act(() => table.current.change(current => ({ ...current, sheets: current.sheets.map(sheet => ({ ...sheet, name: 'typed' })) })))
  const typed = table.current.draft
  expect(table.current.hasChanges).toBe(true)
  await vault.fs.write(PATH, 'agent,b\n')
  tell()
  await wait(400)
  expect(table.current.draft).toBe(typed)
  expect(table.current.saveError).toContain('changed on disk')
  expect(vault.files.get(PATH)).toBe('agent,b\n')
  act(() => table.current.takeLatest!())
  expect(JSON.stringify(table.current.draft)).toContain('agent')
})
