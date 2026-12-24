// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const on = vi.hoisted(() => ({ stored: null as string | null, electron: false, native: false, browserFolder: false, setRoot: vi.fn(), restore: vi.fn() }))
vi.mock('@/services/lego_blocks/units/storageKeyBlock', () => ({ getStoredVaultRoot: () => on.stored }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isElectron: () => on.electron, setVaultRoot: on.setRoot, isCapacitorNative: () => on.native }))
vi.mock('@/services/lego_blocks/integrations/browserVaultFsBlock', () => ({ BROWSER_VAULT_ROOT_BLOCK: 'browser-fs', hasBrowserVaultFSBlock: () => on.browserFolder }))
vi.mock('@/services/lego_blocks/units/folderPickerPluginBlock', () => ({ folderPickerPluginBlock: { restoreBookmark: on.restore } }))

import { useVaultSetupGateBlock } from '@/components/lego_blocks/hooks/shared/useVaultSetupGateBlock'

const gate = () => renderHook(() => useVaultSetupGateBlock()).result

beforeEach(() => {
  Object.assign(on, { stored: null, electron: false, native: false, browserFolder: false })
  on.setRoot.mockReset()
  on.restore.mockReset().mockResolvedValue(undefined)
})
afterEach(cleanup)

describe('when the app asks for a folder', () => {
  it('without one it asks, and with one it does not', () => {
    expect(gate().current.needsVaultSetup).toBe(true)
    on.stored = '/Notes'
    expect(gate().current.needsVaultSetup).toBe(false)
  })

  it('a folder opened in the browser is asked for again until it is connected', () => {
    on.stored = 'browser-fs'
    expect(gate().current.needsVaultSetup).toBe(true)
    on.browserFolder = true
    expect(gate().current.needsVaultSetup).toBe(false)
  })

  it('a phone whose folder cannot be reached keeps the app: a first start would look as if every note were gone', async () => {
    Object.assign(on, { stored: 'cap-picker:Notes', native: true })
    on.restore.mockRejectedValue(new Error('gone'))
    const result = gate()
    await waitFor(() => expect(on.restore).toHaveBeenCalled())
    await act(async () => {})
    expect(result.current.needsVaultSetup).toBe(false)
  })

  it('a first folder opens the app', () => {
    const result = gate()
    act(() => result.current.finishVaultSetup('/Notes'))
    expect(on.setRoot).toHaveBeenCalledWith('/Notes')
    expect(result.current.needsVaultSetup).toBe(false)
  })

  it('asked for another folder, the desktop app does not go back to the old one by itself', () => {
    Object.assign(on, { stored: '/Notes', electron: true })
    const result = gate()
    act(() => result.current.requestVaultSwitch())
    expect(result.current.needsVaultSetup).toBe(true)
    expect(on.setRoot).not.toHaveBeenCalled()
  })
})
