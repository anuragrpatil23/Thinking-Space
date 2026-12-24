// One setting kept in a file, and what all of them share: reading a file as it is now, writing it
// whole, and checking what is given. A file that cannot be read is refused, since writing would
// replace it with little.
import * as fs from 'node:fs'
import * as path from 'node:path'
import { atomicWriteFileBlock } from '../../../../electron/src/lego_blocks/atomicWriteBlock'
import { checkHexColourBlock, sameSettingValueBlock, type SettingKindBlock } from '../../../../electron/src/lego_blocks/settingValueBlock'

export interface FileSettingBlock {
  name: string
  /** The page of Settings it is on, and its row's words there. */
  page: string
  label: string
  kind: SettingKindBlock
  file: string
  /** When a running app shows it; left out when at once. */
  needs?: string
  /** Left out for one that only does something, such as adding a project. */
  read?: () => unknown
  write: (value: unknown) => Promise<void>
  /** Whether what is read back is what was asked for, when that is not "the same". */
  isKept?: (now: unknown, asked: unknown) => boolean
}

export interface SettingsPlacesBlock {
  home: string
  /** The app's data folder on this Mac. */
  userData: string
  /** The folder of the profile named. */
  vaultRoot: string
}

export const ON_OFF_KIND_BLOCK: SettingKindBlock = { type: 'switch' }
export const COLOUR_KIND_BLOCK: SettingKindBlock = { type: 'text', says: 'a colour #rrggbb, or empty for the app\'s choice', check: value => (value === '' ? '' : checkHexColourBlock(value)) }
export const PREFERENCES_FOLDER_BLOCK = '.thinking-space/preferences'
export const NEEDS_RESTART_BLOCK = 'a restart'
export const NEEDS_PAGE_AGAIN_BLOCK = 'opening its page again'

// ── Files ──

/** A file's JSON, or null when there is none. Throws, in plain words, on one that is there and cannot be read. */
export function readJsonFileBlock(file: string): unknown {
  let raw: string
  try {
    raw = fs.readFileSync(file, 'utf-8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    // iCloud keeps a file it has not brought down as a small one beside it.
    if (fs.existsSync(path.join(path.dirname(file), `.${path.basename(file)}.icloud`))) throw new Error(`${file} is in iCloud and not on this Mac yet, so nothing was changed.`)
    return null
  }
  if (!raw.trim()) return null
  try { return JSON.parse(raw) } catch { throw new Error(`${file} cannot be read as JSON, so nothing was changed. Mend it first.`) }
}

export function readObjectFileBlock(file: string): Record<string, unknown> {
  const found = readJsonFileBlock(file)
  if (found === null) return {}
  if (typeof found !== 'object' || Array.isArray(found)) throw new Error(`${file} does not hold names and values, so nothing was changed.`)
  return found as Record<string, unknown>
}

export const writeJsonFileBlock = async (file: string, value: unknown) => {
  await fs.promises.mkdir(path.dirname(file), { recursive: true })
  await atomicWriteFileBlock(file, `${JSON.stringify(value, null, 2)}\n`)
}

export function existingFolderBlock(text: string, home: string): string {
  const full = text === '~' || text.startsWith('~/') ? path.join(home, text.slice(1)) : text
  if (!path.isAbsolute(full)) throw new Error('Give the folder\'s full path.')
  if (!fs.statSync(full, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`There is no folder ${full}.`)
  return path.resolve(full)
}

/** Not the whole disk, nor the home folder or anything above it. */
export function specificFolderBlock(text: string, home: string): string {
  const folder = existingFolderBlock(text, home)
  const real = fs.realpathSync(folder)
  const realHome = fs.existsSync(home) ? fs.realpathSync(home) : home
  if (real === path.dirname(real) || real === realHome || realHome.startsWith(`${real}${path.sep}`)) throw new Error('That folder is too broad. Name the specific one.')
  return folder
}

// ── Checks ──

export const checkRecordBlock = (value: unknown, what: string): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Each ${what} is written {…}.`)
  return value as Record<string, unknown>
}
export const checkListBlock = (value: unknown, says: string): unknown[] => {
  if (!Array.isArray(value)) throw new Error(`It takes ${says}.`)
  return value
}

/** A list the app tidies when it reads it: refused when the app would drop an item or keep another value for it. */
export function tidiedListKindBlock<Item extends object>(says: string, what: string, tidy: (value: unknown) => Item[] | null): SettingKindBlock {
  return {
    type: 'json',
    says,
    check: (value) => {
      const given = checkListBlock(value, says).map(item => checkRecordBlock(item, what))
      const kept = tidy(given) ?? []
      if (kept.length !== given.length) throw new Error(`The app would leave out ${given.length - kept.length} of these. It takes ${says}.`)
      given.forEach((item, index) => {
        for (const [key, asked] of Object.entries(item)) {
          const held = (kept[index] as Record<string, unknown>)[key]
          if (!sameSettingValueBlock(held, asked)) throw new Error(`${what} ${index + 1}: the app would keep ${JSON.stringify(held) ?? 'nothing'} for ${key}, not ${JSON.stringify(asked)}.`)
        }
      })
      return kept
    },
  }
}

export const checkTextBlock = (value: unknown, what: string, max = 2000): string => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${what} is needed, in words.`)
  return value.trim()
}
export const checkWebAddressBlock = (value: unknown): string => {
  const url = checkTextBlock(value, 'An address (url)')
  if (!/^https?:\/\/[^\s/]+/i.test(url)) throw new Error('An address starts with http:// or https://.')
  return url
}
export const checkUniqueIdsBlock = <Item extends { id: string }>(items: Item[]): Item[] => {
  if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('Two of these have the same id.')
  return items
}
export const checkOwnIdBlock = (value: unknown, make: () => string): string => {
  if (value === undefined) return make()
  if (typeof value !== 'string' || !/^[\w.-]{1,120}$/.test(value)) throw new Error('An id is letters, digits, dashes, dots and underscores. Leave it out for a new one.')
  return value
}
