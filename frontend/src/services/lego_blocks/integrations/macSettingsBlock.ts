// The settings kept in files on this Mac: what it writes, where sessions are, linked folders, the local model, the app's own source.
import * as fs from 'node:fs'
import * as path from 'node:path'
import { addLinkedFolderBlock, type LinkedFolderBlock } from '../../../../electron/src/lego_blocks/linkedFoldersBlock'
import { localModelControlPathBlock, readLocalModelControlBlock, writeLocalModelControlBlock, type LocalModelControlBlock } from '../../../../electron/src/lego_blocks/localModelControlCoreBlock'
import { readVaultWritePrefsFileBlock, vaultPrefKeyBlock, writeVaultWritePrefFileBlock } from '../../../../electron/src/lego_blocks/vaultWritePrefsCoreBlock'
import { tabCommandsBlock } from '../units/tabCommandBlock'
import {
  NEEDS_PAGE_AGAIN_BLOCK,
  NEEDS_RESTART_BLOCK,
  ON_OFF_KIND_BLOCK,
  checkListBlock,
  checkRecordBlock,
  checkTextBlock,
  existingFolderBlock,
  readJsonFileBlock,
  readObjectFileBlock,
  specificFolderBlock,
  writeJsonFileBlock,
  type FileSettingBlock,
  type SettingsPlacesBlock,
} from './settingFileBlock'

export function macSettingsBlock({ home, userData, vaultRoot }: SettingsPlacesBlock): FileSettingBlock[] {
  const stateFile = (name: string) => path.join(userData, 'state', name)
  const writePrefsFile = stateFile('vault-write-prefs.json')
  const mayWrite = (name: string, key: 'writeAiRaw' | 'writeAiActivity', label: string): FileSettingBlock => ({
    name, page: 'ai_activity', label, kind: ON_OFF_KIND_BLOCK, file: writePrefsFile, needs: NEEDS_RESTART_BLOCK,
    read: () => { readObjectFileBlock(writePrefsFile); return readVaultWritePrefsFileBlock(writePrefsFile).vaults[vaultPrefKeyBlock(vaultRoot)]?.[key] ?? null },
    write: async (value) => { readObjectFileBlock(writePrefsFile); writeVaultWritePrefFileBlock(writePrefsFile, vaultRoot, { [key]: value as boolean }) },
  })

  const rootsFile = stateFile('ai-session-roots.json')
  const sessionRoot = (source: 'claude' | 'codex', label: string): FileSettingBlock => ({
    name: `activity.${source}Folder`, page: 'ai_activity', label, file: rootsFile, needs: 'opening Activity again',
    kind: { type: 'text', says: 'the full path of a folder, or default', check: value => (value === 'default' ? value : existingFolderBlock(value, home)) },
    read: () => readObjectFileBlock(rootsFile)[source] ?? 'default',
    write: async (value) => { const { [source]: _old, ...rest } = readObjectFileBlock(rootsFile); await writeJsonFileBlock(rootsFile, value === 'default' ? rest : { ...rest, [source]: value }) },
  })

  const sourceFile = stateFile('source-config.json')
  const linkedFile = path.join(userData, 'linked-folders.json')
  const linked = (): LinkedFolderBlock[] => { const found = readJsonFileBlock(linkedFile) ?? []; if (!Array.isArray(found)) throw new Error(`${linkedFile} is not a list, so nothing was changed.`); return found as LinkedFolderBlock[] }
  const linkedSays = 'a JSON list of {"path":"/full/path","kind":"papers|code"}'

  /** Read by whatever runs the model; one that reads no such file goes on as it was. */
  const ofLocalModel = (name: string, label: string, get: (now: LocalModelControlBlock) => boolean, set: (on: boolean) => Partial<LocalModelControlBlock>): FileSettingBlock => ({
    name: `localModel.${name}`, page: 'ai', label, kind: ON_OFF_KIND_BLOCK, file: localModelControlPathBlock(home),
    read: () => get(readLocalModelControlBlock(home)),
    write: async (value) => { await writeLocalModelControlBlock({ ...readLocalModelControlBlock(home), ...set(value as boolean) }, home) },
  })

  return [
    ofLocalModel('run', 'Run the local model', now => now.mode === 'auto', on => ({ mode: on ? 'auto' : 'off' })),
    ofLocalModel('giveWay', 'Give way when the Mac is busy', now => now.giveWayWhenBusy, giveWayWhenBusy => ({ giveWayWhenBusy })),
    // What a tab keeps in a file of its own.
    ...tabCommandsBlock().flatMap(command => command.settings?.(home) ?? []),
    mayWrite('activity.screenTime', 'writeAiRaw', 'Screen Time history'),
    mayWrite('activity.dailySummaries', 'writeAiActivity', 'Daily summaries'),
    sessionRoot('claude', 'Sessions'),
    sessionRoot('codex', 'Sessions'),
    {
      name: 'files.linkedFolders', page: 'explorer', label: 'Linked folders', file: linkedFile, needs: NEEDS_PAGE_AGAIN_BLOCK,
      kind: {
        type: 'json',
        says: linkedSays,
        check: value => checkListBlock(value, linkedSays).map((raw) => {
          const folder = checkRecordBlock(raw, 'folder')
          if (folder.kind !== 'papers' && folder.kind !== 'code') throw new Error('A linked folder is either papers or code.')
          const given = checkTextBlock(folder.path, 'A path')
          // One that is linked already stays as it is, also with its disk away.
          return linked().some(one => one.path === given && one.kind === folder.kind) ? { path: given, kind: folder.kind } : { path: fs.realpathSync(specificFolderBlock(given, home)), kind: folder.kind }
        }),
      },
      read: () => linked().map(({ path: folder, kind }) => ({ path: folder, kind })),
      write: async (value) => {
        const before = linked()
        let next: LinkedFolderBlock[] = []
        for (const folder of value as Array<{ path: string; kind: 'papers' | 'code' }>) {
          const same = before.find(one => one.path === folder.path && one.kind === folder.kind)
          // Its id is in the person's notes and links, so it is kept.
          next = same ? [...next.filter(one => one.id !== same.id), same] : await addLinkedFolderBlock(next, folder.path, folder.kind, home)
        }
        await writeJsonFileBlock(linkedFile, next)
      },
    },
    {
      name: 'advanced.editMode', page: 'advanced', label: 'Change the app itself', kind: ON_OFF_KIND_BLOCK, file: sourceFile, needs: NEEDS_RESTART_BLOCK,
      read: () => readObjectFileBlock(sourceFile).mode === 'live-source',
      write: async (value) => {
        const now = readObjectFileBlock(sourceFile)
        if (value === true && !now.sourcePath) throw new Error('Set advanced.sourceFolder first.')
        await writeJsonFileBlock(sourceFile, { ...now, mode: value ? 'live-source' : 'locked' })
      },
    },
    {
      name: 'advanced.sourceFolder', page: 'advanced', label: 'Change the app itself', file: sourceFile, needs: NEEDS_RESTART_BLOCK,
      kind: {
        type: 'text',
        says: 'the full path of a copy of the app\'s source, or none',
        check: (value) => {
          if (value === 'none') return value
          const folder = specificFolderBlock(value, home)
          if (!fs.existsSync(path.join(folder, 'package.json')) && !fs.existsSync(path.join(folder, 'frontend', 'package.json'))) throw new Error(`${folder} is not a copy of the app's source: it has no package.json.`)
          return folder
        },
      },
      read: () => readObjectFileBlock(sourceFile).sourcePath ?? 'none',
      write: async (value) => { await writeJsonFileBlock(sourceFile, { ...readObjectFileBlock(sourceFile), sourcePath: value === 'none' ? null : value }) },
    },
  ]
}
