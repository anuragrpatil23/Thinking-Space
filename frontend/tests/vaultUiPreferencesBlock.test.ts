import { describe, expect, it } from 'vitest'
import {
  createDefaultVaultUiPreferencesBlock,
  isMoonSceneMessageActiveBlock,
  normalizeMoonSceneMessagesPreferenceBlock,
  normalizeVaultUiPreferencesBlock,
  resolveSelectionColorBlock,
  type MoonSceneMessagePreferenceBlock,
} from '@/services/lego_blocks/units/vaultUiPreferencesBlock'

// What every preferences file was given until 2026-12-22.
const OLD_DEFAULT_COLOR_RULES = [
  { id: 'explorer-color-acceleration-core', folderPath: 'acceleration_core', color: '#1491d4', includeDescendants: false },
  { id: 'explorer-color-acceleration-core-webull', folderPath: 'acceleration_core/Webull', color: '#2e9fe5', includeDescendants: true },
  { id: 'explorer-color-acceleration-core-ideas-ai', folderPath: 'acceleration_core/ideas.ai', color: '#29ab87', includeDescendants: true },
  { id: 'explorer-color-acceleration-core-sfai', folderPath: 'acceleration_core/sfai', color: '#705cca', includeDescendants: true },
  { id: 'explorer-color-acceleration-core-sfj', folderPath: 'acceleration_core/sfj', color: '#e76f51', includeDescendants: true },
  { id: 'explorer-color-acceleration-core-sflc', folderPath: 'acceleration_core/sflc', color: '#f7c44c', includeDescendants: true },
  { id: 'explorer-color-lifeblood-systems', folderPath: 'lifeblood_systems', color: '#964bb4', includeDescendants: false },
  { id: 'explorer-color-lifeblood-systems-ff08', folderPath: 'lifeblood_systems/FF08', color: '#a65ac2', includeDescendants: true },
  { id: 'explorer-color-lifeblood-systems-sfcommunication', folderPath: 'lifeblood_systems/sfcommunication', color: '#8c3caa', includeDescendants: true },
  { id: 'explorer-color-lifeblood-systems-sfdl', folderPath: 'lifeblood_systems/sfdl', color: '#b26ccd', includeDescendants: true },
  { id: 'explorer-color-lifeblood-systems-sftravel', folderPath: 'lifeblood_systems/sftravel', color: '#be84dc', includeDescendants: true },
  { id: 'explorer-color-lifeblood-systems-sfw', folderPath: 'lifeblood_systems/sfw', color: '#aa5fd2', includeDescendants: true },
  { id: 'explorer-color-lifeblood-systems-understanding-myself', folderPath: 'lifeblood_systems/Understanding Myself', color: '#2e9fe5', includeDescendants: true },
]

describe('vaultUiPreferencesBlock', () => {
  it('starts with no folder colour rules', () => {
    expect(createDefaultVaultUiPreferencesBlock().explorerFolderColorRules).toEqual([])
    expect(normalizeVaultUiPreferencesBlock({ explorerIconStyle: 'filled' }).explorerFolderColorRules).toEqual([])
  })

  it('reads the untouched old default as nothing chosen, and keeps an edited one whole', () => {
    expect(normalizeVaultUiPreferencesBlock({ explorerFolderColorRules: OLD_DEFAULT_COLOR_RULES }).explorerFolderColorRules).toEqual([])
    const recoloured = OLD_DEFAULT_COLOR_RULES.map((rule, i) => (i === 0 ? { ...rule, color: '#111111' } : rule))
    const shortened = OLD_DEFAULT_COLOR_RULES.slice(1)
    for (const edited of [recoloured, shortened]) {
      expect(normalizeVaultUiPreferencesBlock({ explorerFolderColorRules: edited }).explorerFolderColorRules).toEqual(edited)
    }
  })

  it('keeps explicit empty explorer folder color rules when user clears them', () => {
    const normalized = normalizeVaultUiPreferencesBlock({
      explorerFolderColorRules: [],
    })
    expect(normalized.explorerFolderColorRules).toEqual([])
  })

  it('defaults moonSceneMessages to empty when missing in stored data', () => {
    const normalized = normalizeVaultUiPreferencesBlock({})
    expect(normalized.moonSceneMessages).toEqual([])
  })

  it('defaults moonSceneIdleAnimationsEnabled to true and respects explicit false', () => {
    expect(normalizeVaultUiPreferencesBlock({}).moonSceneIdleAnimationsEnabled).toBe(true)
    expect(
      normalizeVaultUiPreferencesBlock({ moonSceneIdleAnimationsEnabled: false }).moonSceneIdleAnimationsEnabled,
    ).toBe(false)
  })
})

describe('normalizeMoonSceneMessagesPreferenceBlock', () => {
  it('drops entries with empty text or invalid times and defaults the rest', () => {
    const normalized = normalizeMoonSceneMessagesPreferenceBlock([
      { id: 'a', speaker: 'clawd', text: 'hello', startTime: '09:00', endTime: '10:30', animation: 'wave', enabled: true },
      { id: 'b', speaker: 'astronaut', text: '   ', startTime: '09:00', endTime: '10:00', animation: 'none', enabled: true },
      { id: 'c', speaker: 'astronaut', text: 'bad time', startTime: '9am', endTime: '10:00', animation: 'none', enabled: true },
      { id: 'd', speaker: 'robot', text: 'who am i', startTime: '11:00', endTime: '12:00', animation: 'moonwalk', enabled: 'yes' },
    ])
    expect(normalized).toHaveLength(2)
    expect(normalized[0]).toEqual({
      id: 'a', speaker: 'clawd', text: 'hello', startTime: '09:00', endTime: '10:30', animation: 'wave', enabled: true,
    })
    expect(normalized[1]).toMatchObject({ id: 'd', speaker: 'astronaut', animation: 'none', enabled: true })
  })

  it('deduplicates by id', () => {
    const entry = { speaker: 'clawd', text: 'x', startTime: '09:00', endTime: '10:00', animation: 'none', enabled: true }
    const normalized = normalizeMoonSceneMessagesPreferenceBlock([
      { ...entry, id: 'dup' },
      { ...entry, id: 'dup' },
    ])
    expect(normalized).toHaveLength(1)
  })
})

describe('isMoonSceneMessageActiveBlock', () => {
  const base: MoonSceneMessagePreferenceBlock = {
    id: 'm',
    speaker: 'clawd',
    text: 'hi',
    startTime: '09:00',
    endTime: '17:00',
    animation: 'none',
    enabled: true,
  }
  const at = (h: number, m: number) => new Date(2026, 5, 12, h, m)

  it('matches inside a same-day window, start inclusive, end exclusive', () => {
    expect(isMoonSceneMessageActiveBlock(base, at(9, 0))).toBe(true)
    expect(isMoonSceneMessageActiveBlock(base, at(12, 30))).toBe(true)
    expect(isMoonSceneMessageActiveBlock(base, at(17, 0))).toBe(false)
    expect(isMoonSceneMessageActiveBlock(base, at(8, 59))).toBe(false)
  })

  it('handles windows that wrap midnight', () => {
    const night = { ...base, startTime: '22:00', endTime: '06:00' }
    expect(isMoonSceneMessageActiveBlock(night, at(23, 15))).toBe(true)
    expect(isMoonSceneMessageActiveBlock(night, at(2, 0))).toBe(true)
    expect(isMoonSceneMessageActiveBlock(night, at(12, 0))).toBe(false)
  })

  it('is inactive when disabled or zero-length', () => {
    expect(isMoonSceneMessageActiveBlock({ ...base, enabled: false }, at(12, 0))).toBe(false)
    expect(isMoonSceneMessageActiveBlock({ ...base, startTime: '12:00', endTime: '12:00' }, at(12, 0))).toBe(false)
  })
})

describe('selected item colour', () => {
  const read = (record: Record<string, unknown>) => {
    const { explorerSelectedColor, explorerSelectedColorPicked } = normalizeVaultUiPreferencesBlock(record)
    return [explorerSelectedColor, explorerSelectedColorPicked]
  }

  it('follows the system until a colour is picked', () => {
    expect(read({})).toEqual(['system', false])
    // Every file written before 2026-12-13 carries the old default.
    expect(read({ explorerSelectedColor: '#c73773' })).toEqual(['system', false])
    expect(read({ explorerSelectedColor: 'system', explorerSelectedColorPicked: true })).toEqual(['system', false])
  })

  it('keeps a picked colour, the old default included', () => {
    expect(read({ explorerSelectedColor: '#123456' })).toEqual(['#123456', true])
    expect(read({ explorerSelectedColor: '#c73773', explorerSelectedColorPicked: true })).toEqual(['#c73773', true])
  })

  it('is the Mac’s colour when there is one, else blue', () => {
    expect(resolveSelectionColorBlock('system', '#d07000')).toBe('#d07000')
    expect(resolveSelectionColorBlock('system', null)).toBe('#0063e1')
    expect(resolveSelectionColorBlock('#123456', '#d07000')).toBe('#123456')
  })
})
