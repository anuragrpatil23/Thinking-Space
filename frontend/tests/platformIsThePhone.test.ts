// @vitest-environment jsdom
// isCapacitorNative() is the phone and the tablet. In the Mac app it answered yes as well: the preload gives Capacitor a
// platform of its own, "electron", which Capacitor calls native. Tests had stand-ins for the function, and none could
// see it. So here it is the real Capacitor, told what the preload tells it.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type Page = { CapacitorCustomPlatform?: object; Capacitor?: unknown; electronAPI?: object; androidBridge?: object }
const page = window as unknown as Page

const onTheMac = () => {
  page.CapacitorCustomPlatform = { name: 'electron', plugins: {} }
  page.electronAPI = { isElectron: true }
}
const load = async () => ({ ...await import('@/services/lego_blocks/integrations/fsBlock'), ...await import('@capacitor/core') })

beforeEach(() => { vi.resetModules(); localStorage.clear() })
afterEach(() => { for (const key of ['CapacitorCustomPlatform', 'Capacitor', 'electronAPI', 'androidBridge'] as const) delete page[key]; vi.restoreAllMocks() })

it('is no in the Mac app, which Capacitor itself calls native', async () => {
  onTheMac()
  const { Capacitor, isCapacitorNative, isElectron, getPlatformName } = await load()
  expect([Capacitor.isNativePlatform(), Capacitor.getPlatform()]).toEqual([true, 'electron'])
  expect([isCapacitorNative(), isElectron(), getPlatformName()]).toEqual([false, true, 'electron'])
})

it('is yes on a phone, and no in a browser', async () => {
  page.androidBridge = {}
  expect((await load()).isCapacitorNative()).toBe(true)
  delete page.androidBridge
  delete page.Capacitor
  vi.resetModules()
  expect((await load()).isCapacitorNative()).toBe(false)
})

it('a file is handed over on the Mac as a download, not to a share sheet it has not got', async () => {
  onTheMac()
  const share = vi.fn()
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { share }))
  URL.createObjectURL = () => 'blob:made-up'
  URL.revokeObjectURL = () => {}
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const { downloadFileBlock } = await import('@/services/lego_blocks/integrations/downloadFileBlock')
  downloadFileBlock('a.csv', ['a'], 'text/csv')
  expect(click).toHaveBeenCalledTimes(1)
  expect(share).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
})

it('no key moves: the Mac asks its main process for the AI keys, and an old GitHub token stays where it lies', async () => {
  onTheMac()
  const status = vi.fn(async () => ({ claudeSignIn: false }))
  page.electronAPI = { isElectron: true, aiKeys: { status } }
  const { STORAGE_KEYS, setStorageItem, getStorageItem } = await import('@/services/lego_blocks/units/storageKeyBlock')
  setStorageItem(STORAGE_KEYS.githubSourceToken, 'made-up-token')
  const { readAiKeysBlock } = await import('@/services/lego_blocks/integrations/aiKeysClientBlock')
  const { readPageGithubTokenBlock } = await import('@/services/lego_blocks/integrations/githubTokenStoreBlock')
  await readAiKeysBlock()
  expect(status).toHaveBeenCalled()
  expect(await readPageGithubTokenBlock()).toBe('made-up-token')
  expect(getStorageItem(STORAGE_KEYS.githubSourceToken)).toBe('made-up-token')
})
