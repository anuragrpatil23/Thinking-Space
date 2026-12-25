// @vitest-environment jsdom
// What a tab changed is shown at once, and a read that began before the change comes back after it, with the file as
// it was. The next change was then made to that, and the first was gone from the file.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useTabRecordsBlock } from '@/components/lego_blocks/hooks/useTabRecordsBlock'
import { useTabSettingsBlock } from '@/components/lego_blocks/hooks/useTabSettingsBlock'
import { useTabLogBlock } from '@/components/lego_blocks/hooks/useTabLogBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { tabField } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import { addTabRecordOrch, appendTabLogRowOrch, defineTabCollectionOrch, defineTabLogOrch, saveTabSettingsOrch } from '@/services/orchestrators/tabDataOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault: ReturnType<typeof createMemoryVaultFsBlock>
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
beforeEach(() => {
  localStorage.clear()
  vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
})
afterEach(() => { cleanup(); resetVaultFSInstance() })

describe('a change shown before it is in the file', () => {
  /** Reads that are slow, as from iCloud. */
  const slowReads = (ms: number) => {
    const { read, listFileStats } = vault.fs
    vault.fs.read = async (path) => { const text = await read(path); await pause(ms); return text }
    vault.fs.listFileStats = async (folder) => { const stats = await listFileStats!(folder); await pause(ms); return stats }
  }
  it('to a record is not put back by a read that began before it', async () => {
    const beds = defineTabCollectionOrch({ tab: 'garden', name: 'beds', fields: { plants: tabField.list() } })
    const bed = await addTabRecordOrch(beds, { title: 'One' })
    const { result } = renderHook(() => useTabRecordsBlock(beds))
    await waitFor(() => expect(result.current.records).toHaveLength(1))
    slowReads(60)
    const plants = () => result.current.records[0].plants as string[]
    const add = (plant: string) => { act(() => { void result.current.update(bed.id, { plants: [...plants(), plant] }) }) }
    act(() => { void result.current.reload() })
    await act(() => pause(20))
    add('fern')
    await act(() => pause(60))
    add('moss')
    await act(() => pause(600))
    expect(plants()).toEqual(['fern', 'moss'])
  })
  it('to a row is not put back by a read that began before it', async () => {
    const water = defineTabLogOrch({ tab: 'garden', name: 'water', columns: { litres: tabField.number() } })
    const row = await appendTabLogRowOrch(water, { litres: 1 })
    const { result } = renderHook(() => useTabLogBlock(water))
    await waitFor(() => expect(result.current.rows).toHaveLength(1))
    slowReads(60)
    const litres = () => result.current.rows[0].litres as number
    act(() => { void result.current.reload() })
    await act(() => pause(20))
    act(() => { void result.current.update(row.id, { litres: litres() + 1 }) })
    await act(() => pause(60))
    act(() => { void result.current.update(row.id, { litres: litres() + 1 }) })
    await act(() => pause(600))
    expect(litres()).toBe(3)
  })
  it('to a setting is not put back by a read that began before it', async () => {
    const first = { count: 1 }
    await saveTabSettingsOrch('garden', first)
    const { result } = renderHook(() => useTabSettingsBlock('garden', first))
    await waitFor(() => expect(result.current[2]).toBe('ready'))
    slowReads(60)
    const add = () => { act(() => { result.current[1]({ count: result.current[0].count + 1 }) }) }
    act(() => { window.dispatchEvent(new Event('focus')) })
    await act(() => pause(20))
    add()
    await act(() => pause(60))
    add()
    await act(() => pause(600))
    expect(result.current[0].count).toBe(3)
  })
})
