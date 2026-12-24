// @vitest-environment jsdom
// ui.json is also written by agents and other devices: what the app saves must never put its own older copy back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const files = new Map<string, string>()
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => ({
    read: async (path: string) => { const text = files.get(path); if (text === undefined) throw new Error('missing'); return text },
    write: async (path: string, text: string) => { files.set(path, text) },
    exists: async (path: string) => files.has(path),
    mkdir: async () => undefined,
  }),
  isElectron: () => false,
  isCapacitorNative: () => false,
}))

import { STORAGE_KEYS, getAiActivityAiTitlesEnabled, getAiActivityRestDays, setAiActivityRestDays, setAiActivitySetMode } from '@/services/lego_blocks/units/storageKeyBlock'
import { adoptFileActivityIgnoredPathsOrch, writeFileActivityIgnoredPaths } from '@/services/orchestrators/fileActivityOrch'
import { readFileActivityIgnoredPaths } from '@/services/lego_blocks/integrations/fileActivityBlock'
import { VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH, initAiActivityPrefsRoamingOrch, setExplorerIconStylePreferenceOrch, setMoonSceneIdleAnimationsEnabledOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'

const PATH = '.thinking-space/preferences/ui.json'
const file = () => JSON.parse(files.get(PATH)!)
const edit = (change: (now: Record<string, any>) => void) => { const now = file(); change(now); files.set(PATH, JSON.stringify(now)) }

beforeEach(async () => {
  vi.useFakeTimers()
  files.clear()
  localStorage.setItem(STORAGE_KEYS.vaultRoot, '/vault')
  files.set(PATH, JSON.stringify({ aiActivityPrefs: { setMode: false, calendarMode: false, aiTitlesEnabled: true, restDays: [1], spawnPatterns: [] }, round: Math.random() }))
  await initAiActivityPrefsRoamingOrch()
})
afterEach(() => { vi.useRealTimers() })

describe('ui.json, changed by something else while the app runs', () => {
  it('keeps that change when the app saves another of the same group', async () => {
    edit((now) => { now.aiActivityPrefs.aiTitlesEnabled = false; now.aiActivityPrefs.restDays = [3] })
    setAiActivitySetMode(true)
    await vi.advanceTimersByTimeAsync(2000)
    expect(file().aiActivityPrefs).toMatchObject({ setMode: true, aiTitlesEnabled: false, restDays: [3] })
  })

  it('takes it when the person comes back to the app, and tells the app', async () => {
    const heard = vi.fn()
    window.addEventListener(VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH, heard)
    window.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(0)
    expect(heard).not.toHaveBeenCalled()
    edit((now) => { now.aiActivityPrefs.aiTitlesEnabled = false })
    window.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(0)
    expect(getAiActivityAiTitlesEnabled()).toBe(false)
    expect(heard).toHaveBeenCalledTimes(1)
    window.removeEventListener(VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH, heard)
  })

  it('does not take the file\'s older value over one just chosen here', async () => {
    setAiActivityRestDays([5])
    edit((now) => { now.moonSceneIdleAnimationsEnabled = false })
    window.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(0)
    expect(getAiActivityRestDays()).toEqual([5])
    await vi.advanceTimersByTimeAsync(2000)
    expect(file()).toMatchObject({ moonSceneIdleAnimationsEnabled: false, aiActivityPrefs: { restDays: [5] } })
  })

  it('is not told of its own save', async () => {
    const heard = vi.fn()
    window.addEventListener(VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH, heard)
    await setMoonSceneIdleAnimationsEnabledOrch(false)
    window.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(0)
    expect(heard).not.toHaveBeenCalled()
    window.removeEventListener(VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH, heard)
  })

  it('keeps both of two saves made at once', async () => {
    await Promise.all([setExplorerIconStylePreferenceOrch('filled'), setMoonSceneIdleAnimationsEnabledOrch(false)])
    expect(file()).toMatchObject({ explorerIconStyle: 'filled', moonSceneIdleAnimationsEnabled: false })
  })

  it('leaves a file it cannot read as it is, and says the save failed', async () => {
    files.set(PATH, '{ "explorerIconStyle": "filled", ')
    await expect(setMoonSceneIdleAnimationsEnabledOrch(false)).rejects.toThrow('nothing was changed')
    expect(files.get(PATH)).toBe('{ "explorerIconStyle": "filled", ')
  })
})

describe('the files left out of activity', () => {
  it('follow the vault, emptied too, but a list only ever kept here is saved there first', () => {
    localStorage.removeItem(STORAGE_KEYS.fileActivityIgnoredShared)
    writeFileActivityIgnoredPaths(['old'])
    expect(adoptFileActivityIgnoredPathsOrch([])).toEqual(['old'])
    expect(adoptFileActivityIgnoredPathsOrch(['old'])).toBeNull()
    expect(adoptFileActivityIgnoredPathsOrch([])).toBeNull()
    expect(readFileActivityIgnoredPaths()).toEqual([])
  })
})
