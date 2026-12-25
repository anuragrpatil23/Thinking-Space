import { beforeEach, expect, it } from 'vitest'

import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { tabField } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import {
  appendTabJournalEntryOrch, appendTabLogRowOrch, defineTabCollectionOrch, defineTabJournalOrch, defineTabLogOrch, defineTabThingsOrch,
  removeTabRecordOrch, resetTabDataCachesOrch, saveTabSettingsOrch, setTabThingAsideOrch, updateTabRecordOrch,
} from '@/services/orchestrators/tabDataOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

// A phone writes the file in the moment between the app's last read and its write. Found by tests/tabDataWalk.test.tsx:
// what the phone wrote was gone.
let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => { resetTabDataCachesOrch(); vault = createMemoryVaultFsBlock(); setVaultFSInstance(vault.fs) })

const fields = { note: tabField.text() }
const beds = defineTabCollectionOrch({ tab: 'garden', name: 'beds', fields })
const plants = defineTabThingsOrch({ tab: 'garden', name: 'plants', fields })
const water = defineTabLogOrch({ tab: 'garden', name: 'water', columns: fields })
const diary = defineTabJournalOrch({ tab: 'garden', name: 'diary' })
const NOTE = '---\ntitle: One\n---\n\nWords\n'
const phoned = (text: string) => text.replace('title: One', 'title: One\nphone: yes')

it.each<[string, string, string, (text: string) => string, () => Promise<unknown>, string]>([
  ['an item', `${beds.folder}/one.md`, NOTE, phoned, () => updateTabRecordOrch(beds, 'one', { note: 'mine' }), 'mine'],
  ['a thing set aside', `${plants.folder}/one/one.md`, NOTE, phoned, () => setTabThingAsideOrch(plants, 'one', true), 'set_aside: true'],
  ['a log', water.path, 'id,note\nr1,a\n', text => `${text}r2,phone\n`, () => appendTabLogRowOrch(water, { note: 'mine' }), 'mine'],
  ['a journal', diary.path, '### 2026-12-01\nOne.\n', text => `${text}\n### 2026-12-02\nFrom the phone.\n`, () => appendTabJournalEntryOrch(diary, { text: 'mine' }), 'mine'],
  ['the settings', 'personal-tabs/garden/settings.json', '{}\n', () => '{ "phone": 1 }\n', () => saveTabSettingsOrch('garden', { goal: 'mine' }), 'mine'],
  ['a removed item', `${beds.folder}/one.md`, NOTE, phoned, () => removeTabRecordOrch(beds, 'one'), 'title: One'],
])('%s keeps both', async (_what, path, text, phone, change, mine) => {
  vault.files.set(path, text)
  const { write } = vault.fs
  let isFirst = true
  vault.fs.write = async (to, next, options) => {
    if (isFirst) { isFirst = false; vault.files.set(path, phone(text)) }
    if (typeof options?.expected === 'string' && vault.files.get(to) !== options.expected) throw new VaultFileChangedError(to)
    await write(to, next, options)
  }
  await change()
  const all = [...vault.files.values()].join('\n')
  expect(all).toContain('phone')
  expect(all).toContain(mine)
})
