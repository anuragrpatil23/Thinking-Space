// @vitest-environment jsdom
// A table that something else writes while it is open: an agent, Numbers, another device.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import type { TableDocumentBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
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

// act() draws the page only at its end, as a Mac with its hands full does: what is true by then is not what was last drawn.
const later = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const typeIn = (table: { change: (edit: (current: TableDocumentBlock) => TableDocumentBlock) => void }, value: string) => (
  table.change(current => ({ ...current, sheets: current.sheets.map(sheet => ({ ...sheet, rows: sheet.rows.map((row, line) => row.map((cell, at) => (line === 0 && at === 1 ? { ...cell, value } : cell))) })) }))
)
it('knows its own save, also when the page is drawn long after it', async () => {
  const table = await open('edit')
  act(() => typeIn(table.current, 'typed'))
  await act(async () => { await table.current.save(); await later(500) })
  expect(vault.files.get(PATH)).toContain('typed')
  expect(table.current.saveError).toBeNull()
})

it('a cell typed while the file is read again is kept, also when the page has not been drawn since', async () => {
  const table = await open('edit')
  await vault.fs.write(PATH, 'agent,b\n')
  const { read } = vault.fs
  vault.fs.read = async (path) => { await later(100); return read(path) }
  await act(async () => {
    heard.forEach(listener => listener({ kind: 'change', relPath: PATH }))
    await later(330)
    typeIn(table.current, 'typed')
    await later(500)
  })
  expect(JSON.stringify(table.current.draft)).toContain('typed')
  expect(table.current.saveError).toContain('changed on disk')
})

it('a cell typed just after the file was read again goes onto what was read', async () => {
  const table = await open('edit')
  await vault.fs.write(PATH, 'agent,b\n')
  await act(async () => {
    heard.forEach(listener => listener({ kind: 'change', relPath: PATH }))
    await later(400)
    typeIn(table.current, 'typed')
    await later(10)
  })
  await act(async () => { await table.current.save() })
  expect(vault.files.get(PATH)).toBe('agent,typed\n')
})

it('a cell typed in the moment a save ends, before the page is drawn, is still to be saved', async () => {
  const table = await open('edit')
  act(() => typeIn(table.current, 'one'))
  await act(async () => { await table.current.save(); typeIn(table.current, 'two') })
  expect(table.current.isEditing && table.current.hasChanges).toBe(true)
  await act(async () => { await table.current.save() })
  expect(vault.files.get(PATH)).toContain('two')
})

it('Edit begins from what is in the file now, also when that is not drawn yet', async () => {
  const table = await open('view')
  await vault.fs.write(PATH, 'agent,b\n')
  await act(async () => {
    heard.forEach(listener => listener({ kind: 'change', relPath: PATH }))
    await later(400)
    table.current.startEditing()
  })
  act(() => typeIn(table.current, 'typed'))
  await act(async () => { await table.current.save() })
  expect(vault.files.get(PATH)).toBe('agent,typed\n')
})

it('Edit pressed once more, before the page is drawn, does not hide that another wrote', async () => {
  const table = await open('edit')
  await vault.fs.write(PATH, 'agent,b\n')
  await act(async () => { await table.current.save(); table.current.startEditing() })
  expect(table.current.saveError).toMatch(/changed/)
  expect(table.current.takeLatest).toBeTruthy()
})
