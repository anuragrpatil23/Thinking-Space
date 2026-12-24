// The settings kept in files, for `thinkspc settings`: in the vault (every
// device has them) and on this Mac. Each knows how to read itself, what it may
// be, and how to change its own part of a file and nothing else in it.
//
// Every change reads the file as it is now, is refused when the file cannot be
// read (it would be replaced with little), and lands whole or not at all.

import type { FileSettingBlock, SettingsPlacesBlock } from './settingFileBlock'
import { macSettingsBlock } from './macSettingsBlock'
import { createProfileSettingsBlock } from './profileSettingsBlock'
import { createProjectSettingsBlock } from './projectSettingsBlock'
import { createTabSettingsBlock } from './tabSettingsBlock'
import { vaultSettingsBlock } from './vaultSettingsBlock'

export function createSettingsFilesBlock(places: SettingsPlacesBlock) {
  const tabs = createTabSettingsBlock(places.vaultRoot)
  const projects = createProjectSettingsBlock(places.vaultRoot)
  const profiles = createProfileSettingsBlock(places)

  /** `projects.<key>.<field>`: a key may hold dots, a field does not. */
  function parted(name: string): FileSettingBlock | null {
    const [group] = name.split('.', 1)
    const last = name.lastIndexOf('.')
    if (last <= group.length) return null
    const middle = name.slice(group.length + 1, last)
    const field = name.slice(last + 1)
    if (group === 'tabs') return tabs.setting(middle, field)
    if (group === 'projects') return projects.setting(middle, field)
    return group === 'profiles' ? profiles.setting(middle, field) : null
  }
  const plain = [...vaultSettingsBlock(places.vaultRoot), ...macSettingsBlock(places), ...projects.actions, profiles.newProfile]

  return {
    find: (name: string): FileSettingBlock | null => plain.find(setting => setting.name === name) ?? parted(name),
    /** Every one there is now: also each project's, tab's and profile's. A file that cannot be read is said by its own settings, and hides no other. */
    all: (): FileSettingBlock[] => {
      const each = (names: () => string[], fields: readonly string[], make: (name: string, field: string) => FileSettingBlock | null) => {
        let found: string[]
        try { found = names() } catch { found = [] }
        return found.flatMap(name => fields.flatMap(field => make(name, field) ?? []))
      }
      return [
        ...plain,
        ...each(projects.keys, projects.fields, projects.setting),
        ...each(tabs.ids, tabs.fields, tabs.setting),
        ...each(() => profiles.list().map(profile => profile.id), profiles.fields, profiles.setting),
      ]
    },
    profiles: profiles.list,
    rootOf: profiles.rootOf,
  }
}
