// The settings of one personal tab, kept in the vault: `tabs.<id>.<field>`.
import * as fs from 'node:fs'
import * as path from 'node:path'
import { sameSettingValueBlock } from '../../../../electron/src/lego_blocks/settingValueBlock'
import { cleanPersonalTabNameBlock } from '../units/personalTabNamesBlock'
import { TAB_FOLDER_GRANTS_ROOT_BLOCK, checkTabDataFoldersBlock, cleanTabVaultPathBlock, type TabDataFolderBlock } from '../units/tabDataFoldersBlock'
import { PREFERENCES_FOLDER_BLOCK, checkListBlock, checkRecordBlock, readObjectFileBlock, writeJsonFileBlock, type FileSettingBlock } from './settingFileBlock'

const TAB_FIELDS = ['name', 'icon', 'folders', 'choices'] as const

export function createTabSettingsBlock(vaultRoot: string) {
  const vaultFile = (relative: string) => path.join(vaultRoot, relative)
  const tabFiles = (id: string) => ({ name: vaultFile(`${PREFERENCES_FOLDER_BLOCK}/personal-tabs/${id}.json`), folders: vaultFile(`${TAB_FOLDER_GRANTS_ROOT_BLOCK}/${id}.json`), choices: vaultFile(`personal-tabs/${id}/settings.json`) })
  function tabSetting(id: string, field: string): FileSettingBlock | null {
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(id)) return null
    const files = tabFiles(id)
    const base = { name: `tabs.${id}.${field}`, page: `tab:${id}` }
    if (field === 'name' || field === 'icon') {
      const key = field === 'name' ? 'label' : 'iconText'
      const says = field === 'name' ? 'up to 40 letters, empty for the tab\'s own' : 'up to three letters or an emoji, empty for the tab\'s own'
      return {
        ...base, label: field === 'name' ? 'Name' : 'Icon', file: files.name,
        kind: { type: 'text', says, check: (value) => { if (cleanPersonalTabNameBlock({ [key]: value })[key] !== value) throw new Error(`It takes ${says}.`); return value } },
        read: () => cleanPersonalTabNameBlock(readObjectFileBlock(files.name))[key],
        write: async (value) => { await writeJsonFileBlock(files.name, { ...cleanPersonalTabNameBlock(readObjectFileBlock(files.name)), [key]: value }) },
      }
    }
    if (field === 'folders') {
      const says = 'a JSON list of {"path":"Money/statements","indexed":true}, folders inside the vault'
      return {
        ...base, label: 'Folders it may use', file: files.folders,
        kind: {
          type: 'json',
          says,
          check: (value) => {
            const problem = checkTabDataFoldersBlock(checkListBlock(value, says))
            if (problem) throw new Error(problem)
            return (value as TabDataFolderBlock[]).map(folder => ({ path: cleanTabVaultPathBlock(folder.path) as string, indexed: folder.indexed !== false }))
          },
        },
        read: () => readObjectFileBlock(files.folders).folders ?? [],
        write: async (value) => { await writeJsonFileBlock(files.folders, { folders: value }) },
      }
    }
    if (field !== 'choices') return null
    return {
      ...base, label: 'The tab\'s own choices', file: files.choices, needs: 'opening the tab again',
      kind: { type: 'json', says: 'JSON {"<name>": <value>}: those are changed, the rest is kept. Only the tab knows what each may be', check: value => checkRecordBlock(value, 'tab\'s choices') },
      read: () => readObjectFileBlock(files.choices),
      write: async (value) => { await writeJsonFileBlock(files.choices, { ...readObjectFileBlock(files.choices), ...(value as object) }) },
      isKept: (now, asked) => Object.entries(asked as object).every(([key, value]) => sameSettingValueBlock((now as Record<string, unknown>)[key], value)),
    }
  }
  const namesIn = (folder: string, isOne: (entry: fs.Dirent) => boolean, name: (entry: fs.Dirent) => string) => {
    try { return fs.readdirSync(folder, { withFileTypes: true }).filter(isOne).map(name) } catch { return [] }
  }
  const tabIds = () => [...new Set([
    ...namesIn(vaultFile('personal-tabs'), entry => entry.isDirectory() && !/^[._]/.test(entry.name), entry => entry.name),
    ...namesIn(vaultFile(`${PREFERENCES_FOLDER_BLOCK}/personal-tabs`), entry => entry.name.endsWith('.json') && !entry.name.startsWith('.'), entry => entry.name.slice(0, -5)),
  ])].sort()

  return { ids: tabIds, fields: TAB_FIELDS, setting: tabSetting }
}
