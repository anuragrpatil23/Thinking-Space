import { beforeEach, describe, expect, it, vi } from 'vitest'

const files = new Map<string, string>()
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => ({
    read: async (path: string) => { const text = files.get(path); if (text === undefined) throw new Error('missing'); return text },
    write: async (path: string, text: string) => { files.set(path, text) },
    exists: async (path: string) => files.has(path),
    mkdir: async () => undefined,
  }),
}))

// What the real old list holds is not said anywhere (its fingerprint is), so this one stands in for it.
vi.mock('@/services/lego_blocks/units/readingMarkBlock', async (original) => ({
  ...(await original<object>()),
  hashReadingMarkTextBlock: (text: string) => (text.includes('Old default') ? '1b18606a38277d' : text),
}))

import { readVaultUiPreferencesOrch, setExplorerIconStylePreferenceOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'

const PATH = '.thinking-space/preferences/ui.json'
beforeEach(() => files.clear())

describe('the preferences file shared by devices on different versions', () => {
  it('keeps a setting this version does not know when another one is saved', async () => {
    files.set(PATH, JSON.stringify({ explorerIconStyle: 'outline', someTabSwitch: true, fromLater: { a: 1 } }))
    await readVaultUiPreferencesOrch()
    await setExplorerIconStylePreferenceOrch('filled')
    expect(JSON.parse(files.get(PATH)!)).toMatchObject({ explorerIconStyle: 'filled', someTabSwitch: true, fromLater: { a: 1 } })
  })

  it('does not bring back the old colour rules nobody chose', async () => {
    files.set(PATH, JSON.stringify({ explorerFolderColorRules: [{ id: 'old', folderPath: 'Old default', color: '#112233' }] }))
    await setExplorerIconStylePreferenceOrch('filled')
    expect(JSON.parse(files.get(PATH)!).explorerFolderColorRules).toEqual([])
  })
})
