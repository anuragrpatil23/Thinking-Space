// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ order: [] as string[], onSynced: undefined as undefined | (() => void), lastSync: 100 }))
const ok = { totalFiles: 1, parsedNodes: 0, skippedFiles: 0, deletedNodes: 0, errors: [], durationMs: 1 }

vi.mock('@/services/orchestrators/vaultLiveRefreshOrch', () => ({
  startVaultLiveRefresh: (_root: unknown, options: { onSynced: () => void }) => {
    calls.order.push('live refresh')
    calls.onSynced = options.onSynced
    return () => { calls.order.push('stopped') }
  },
}))
// What follows the first sync has tests of its own (readNotesOnce, movedPathReferences).
vi.mock('@/services/orchestrators/readNotesOnceOrch', () => ({ startReadingNotesOnceOrch: () => () => {} }))
vi.mock('@/services/orchestrators/movedPathReferencesOrch', () => ({ finishMovedLinksOrch: async () => {} }))
vi.mock('@/services/orchestrators/vaultSyncOrch', () => ({
  smartSync: vi.fn(async () => { calls.order.push('sync'); return ok }),
  fullSync: vi.fn(async () => { calls.order.push('rebuild'); return ok }),
  getLastSyncTimestamp: () => calls.lastSync,
  setLastSyncTimestamp: (seconds: number) => { calls.lastSync = seconds },
}))

import { useVaultSyncBlock, type UseVaultSyncBlock } from '@/components/lego_blocks/hooks/useVaultSyncBlock'

let root: Root
let hook: UseVaultSyncBlock

function Probe(props: { needsVaultSetup: boolean; isBackgroundAuthority: boolean }) {
  hook = useVaultSyncBlock(props)
  return null
}

const show = (props: { needsVaultSetup: boolean; isBackgroundAuthority: boolean }) =>
  act(async () => { root.render(<Probe {...props} />) })

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  calls.order = []
  calls.lastSync = 100
  root = createRoot(document.createElement('div'))
})
afterEach(async () => {
  await act(async () => { root.unmount() })
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useVaultSyncBlock', () => {
  it('waits for a vault, then starts live refresh and one sync, and stops on unmount', async () => {
    await show({ needsVaultSetup: true, isBackgroundAuthority: true })
    expect(calls.order).toEqual([])
    await show({ needsVaultSetup: false, isBackgroundAuthority: true })
    expect(calls.order).toEqual(['live refresh', 'sync'])
    expect(hook.lastSyncSummary).toMatchObject({ mode: 'sync', result: ok })
    await show({ needsVaultSetup: false, isBackgroundAuthority: false })
    expect(calls.order).toEqual(['live refresh', 'sync', 'stopped'])
  })

  it('syncs nothing on its own in a window that is not the background authority', async () => {
    await show({ needsVaultSetup: false, isBackgroundAuthority: false })
    expect(calls.order).toEqual([])
    expect(hook.lastSyncedAt).toBe(100)
  })

  it('shows the time of a whole-vault sync that live refresh ran', async () => {
    await show({ needsVaultSetup: false, isBackgroundAuthority: true })
    calls.lastSync = 250
    await act(async () => { calls.onSynced?.() })
    expect(hook.lastSyncedAt).toBe(250)
  })

  it('records the start of a rebuild as the last-sync time', async () => {
    await show({ needsVaultSetup: false, isBackgroundAuthority: false })
    const before = Math.floor(Date.now() / 1000)
    await act(async () => { await hook.runSyncAction('rebuild') })
    expect(calls.order).toEqual(['rebuild'])
    expect(hook.lastSyncedAt).toBeGreaterThanOrEqual(before)
    expect(hook.syncActionRunning).toBeNull()
  })
})
