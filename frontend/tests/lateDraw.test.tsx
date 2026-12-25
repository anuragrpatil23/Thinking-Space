// @vitest-environment jsdom
// Work that comes back when the page was not drawn yet since: it is judged by what is true then, not by what was last
// drawn. act() draws only at its end, as a Mac with its hands full does.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useTableFileBlock } from '@/components/lego_blocks/hooks/shared/useTableFileBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const PATH = 'tables/a.csv'
let vault: ReturnType<typeof createMemoryVaultFsBlock>
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const refresh = () => dispatchGlobalSyncRefreshBlock({ source: 'topbar', requestedAt: 0, vaultSyncAttempted: true, vaultSyncSucceeded: true })
beforeEach(() => {
  localStorage.clear()
  vault = createMemoryVaultFsBlock({ [PATH]: 'old,b\n' })
  setVaultFSInstance(vault.fs)
})
afterEach(() => { cleanup(); resetVaultFSInstance() })

describe('an open table', () => {
  const open = async () => {
    const { result } = renderHook(() => useTableFileBlock({ path: PATH, initialMode: 'edit' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    return result
  }
  const type = (table: Awaited<ReturnType<typeof open>>, name: string) => table.current.change(now => ({ ...now, sheets: now.sheets.map(sheet => ({ ...sheet, rows: [[name, 'b']], cells: undefined, name })) }) as never)

  it('knows its own save', async () => {
    const table = await open()
    act(() => type(table, 'mine'))
    await act(async () => {
      await table.current.save()
      refresh()
      await pause(50)
    })
    expect(table.current.saveError).toBeNull()
  })

  it('keeps what is typed while the file is read again', async () => {
    const table = await open()
    await vault.fs.write(PATH, 'agent,b\n')
    await act(async () => {
      refresh()
      type(table, 'mine')
      await pause(50)
    })
    expect(JSON.stringify(table.current.draft)).toContain('mine')
    expect(table.current.saveError).toContain('changed on disk')
  })
})
