// The profiles of this Mac: `profiles.<id>.<field>`, and adding one.
import * as path from 'node:path'
import { createProfileRegistryBlock, DEFAULT_PROFILE_ID_BLOCK, type ProfileRecordBlock } from '../../../../electron/src/lego_blocks/profileRegistryCoreBlock'
import { checkSettingValueBlock, textKindBlock, type SettingKindBlock } from '../../../../electron/src/lego_blocks/settingValueBlock'
import {
  COLOUR_KIND_BLOCK,
  NEEDS_RESTART_BLOCK,
  checkRecordBlock,
  readObjectFileBlock,
  specificFolderBlock,
  writeJsonFileBlock,
  type FileSettingBlock,
  type SettingsPlacesBlock,
} from './settingFileBlock'

export function createProfileSettingsBlock({ home, userData }: Pick<SettingsPlacesBlock, 'home' | 'userData'>) {
  const stateFile = (name: string) => path.join(userData, 'state', name)
  const profilesFile = stateFile('profiles.json')
  const rootFile = stateFile('vault-root.json')
  const defaultRoot = () => { const root = readObjectFileBlock(rootFile).vaultRoot; return typeof root === 'string' && root.trim() ? root.trim() : null }
  // Its name is worked out by the app from the Mac's account when nobody gave one.
  const registry = createProfileRegistryBlock({ file: () => profilesFile, defaultName: () => 'Main', defaultRoot })
  const profiles = (): ProfileRecordBlock[] => { readObjectFileBlock(profilesFile); return registry.list() }
  const PROFILE_FIELDS: Record<string, { label: string; kind: SettingKindBlock; read: (profile: ProfileRecordBlock) => unknown }> = {
    name: { label: 'Name', kind: textKindBlock('a name of up to 64 letters', 64, /\S/), read: profile => profile.name },
    colour: { label: 'Colour', kind: COLOUR_KIND_BLOCK, read: profile => profile.accentColor ?? '' },
    icon: { label: 'Icon', kind: textKindBlock('an emoji, or empty for its first letter', 8, /^[^<>&"'`]*$/), read: profile => profile.icon ?? '' },
    folder: { label: 'Folder', kind: { type: 'text', says: 'the full path of a folder no other profile has', check: value => specificFolderBlock(value, home) }, read: profile => registry.rootOf(profile) },
  }
  function profileSetting(id: string, field: string): FileSettingBlock | null {
    const known = Object.prototype.hasOwnProperty.call(PROFILE_FIELDS, field) ? PROFILE_FIELDS[field] : undefined
    if (!known) return null
    const find = () => { const profile = profiles().find(one => one.id === id); if (!profile) throw new Error(`There is no profile "${id}".`); return profile }
    const isDefaultFolder = field === 'folder' && id === DEFAULT_PROFILE_ID_BLOCK
    return {
      name: `profiles.${id}.${field}`, page: field === 'folder' ? 'folder' : 'space_profiles', label: known.label, kind: known.kind, file: isDefaultFolder ? rootFile : profilesFile, needs: NEEDS_RESTART_BLOCK,
      read: () => known.read(find()),
      write: async (value) => {
        find()
        if (isDefaultFolder) {
          registry.assertFree(value as string, id)
          await writeJsonFileBlock(rootFile, { ...readObjectFileBlock(rootFile), vaultRoot: value })
        } else {
          registry.update(id, field === 'folder' ? { vaultRoot: value as string } : field === 'name' ? { name: value as string } : field === 'colour' ? { accentColor: (value as string) || null } : { icon: (value as string) || null })
        }
      },
    }
  }
  const newProfileSays = 'JSON {"name","folder","colour"?,"icon"?}'
  const newProfile: FileSettingBlock = {
    name: 'profiles.new', page: 'space_profiles', label: 'Add profile', file: profilesFile, needs: NEEDS_RESTART_BLOCK,
    kind: {
      type: 'json',
      says: newProfileSays,
      check: (value) => {
        const given = checkRecordBlock(value, 'profile')
        for (const field of Object.keys(given)) if (!Object.prototype.hasOwnProperty.call(PROFILE_FIELDS, field)) throw new Error(`A profile has no ${field}. It takes ${newProfileSays}.`)
        if (given.name === undefined || given.folder === undefined) throw new Error(`It takes ${newProfileSays}.`)
        return Object.fromEntries(Object.entries(given).map(([field, asked]) => [field, checkSettingValueBlock(PROFILE_FIELDS[field].kind, asked)]))
      },
    },
    write: async (value) => {
      const { name, folder, colour: accent, icon } = value as Record<string, string>
      profiles()
      registry.create({ name, vaultRoot: folder, accentColor: accent || null, icon: icon || null })
    },
  }

  return { list: profiles, rootOf: registry.rootOf, fields: Object.keys(PROFILE_FIELDS), setting: profileSetting, newProfile }
}
