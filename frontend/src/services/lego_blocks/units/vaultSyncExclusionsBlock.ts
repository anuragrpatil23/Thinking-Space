// Vault sync exclusion registry — vault-relative path prefixes that the
// indexer (walk + parse + IndexedDB cache) should skip. Files at excluded
// prefixes still live on disk and remain accessible across devices, but
// they don't get indexed, parsed, or trigger sync churn.
//
// Primary use case: high-frequency app-data writes (e.g. price tick/quote
// snapshots) where the data belongs in the vault for cross-device access
// but has no business being a first-class hierarchy node.

//
// A folder can hold both: a tab's syncs fill it with data, and a person or a session writes notes
// in it. It then says which of its files are notes, by patterns from the folder, such as
// `gaps/**/*.md` (`*` is anything in one name, `**` any folders). Those are indexed like any
// other note. Say what is a note, not what is data: a new kind of data then stays out by itself.
//
// Three sources: the prefixes stored on this device (extensions and tabs
// add them), the data folders personal tabs declare `indexed: false`
// (tabDataFoldersBlock.ts), which come with the tab's code on every device, and
// the folders the person left out in Settings, which are in the vault's ui.json
// (`loadFoldersLeftOutOrch` reads them before each sync).
// Only the stored ones go into the vault's managed .gitignore: a tab's data
// stays in the vault's history unless the person says otherwise.

import { getJsonStorageItem, getStorageItem, setJsonStorageItem, STORAGE_KEYS } from './storageKeyBlock'
import { notesInTabDataFolderBlock, unindexedTabDataFoldersBlock } from './tabDataFoldersBlock'

function normalizePrefix(value: string): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .trim()
  return trimmed.length > 0 ? trimmed : null
}

function readRaw(): string[] {
  const raw = getJsonStorageItem<unknown>(STORAGE_KEYS.vaultSyncExcludedPrefixes, [])
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    const normalized = normalizePrefix(typeof entry === 'string' ? entry : '')
    if (!normalized || seen.has(normalized)) continue
    seen.add(normalized)
    out.push(normalized)
  }
  return out
}

function writeRaw(prefixes: string[]): void {
  setJsonStorageItem(STORAGE_KEYS.vaultSyncExcludedPrefixes, prefixes)
}

let leftOut: string[] = []

/** A list of vault folders as people and agents write it, tidied. What is no folder inside the vault is dropped. */
export function tidyFolderListBlock(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const folders = value.map(entry => normalizePrefix(entry)).filter((entry): entry is string => entry !== null && !entry.split('/').some(part => part === '..' || part === '.'))
  return [...new Set(folders)]
}

/** The folders the person left out, as last read from the vault. Answers whether that was news. */
export function setFoldersLeftOutBlock(folders: string[]): boolean {
  if (JSON.stringify(folders) === JSON.stringify(leftOut)) return false
  leftOut = folders
  return true
}

/** Every prefix the indexer skips: the stored ones, the tabs' unindexed data folders and the folders the person left out. */
export function getSyncExcludedPathPrefixes(): string[] {
  const others = [...unindexedTabDataFoldersBlock(), ...leftOut]
  return others.length > 0 ? [...new Set([...readRaw(), ...others])] : readRaw()
}

/** Only the prefixes stored on this device: what the managed .gitignore lists. */
export function getStoredSyncExcludedPathPrefixes(): string[] {
  return readRaw()
}

/** Returns the normalized prefix that was added, or null if no change. `notes`: the patterns of its files that are notes. */
export function addSyncExcludedPathPrefix(prefix: string, notes: string[] = []): string | null {
  const normalized = normalizePrefix(prefix)
  if (!normalized) return null
  const known = readNotes()
  if (JSON.stringify(known[normalized] ?? []) !== JSON.stringify(notes)) setJsonStorageItem(STORAGE_KEYS.vaultSyncExcludedNotes, { ...known, [normalized]: notes })
  const current = readRaw()
  if (current.includes(normalized)) return null
  current.push(normalized)
  writeRaw(current)
  return normalized
}

/** Returns true if a prefix was removed. */
export function removeSyncExcludedPathPrefix(prefix: string): boolean {
  const normalized = normalizePrefix(prefix)
  if (!normalized) return false
  const current = readRaw()
  const next = current.filter(p => p !== normalized)
  if (next.length === current.length) return false
  writeRaw(next)
  return true
}

export function isPathSyncExcluded(path: string, prefixes?: string[]): boolean {
  const list = prefixes ?? getSyncExcludedPathPrefixes()
  if (list.length === 0) return false
  const normalized = normalizePrefix(path)
  if (!normalized) return false
  return list.some(prefix => normalized === prefix || (normalized.startsWith(`${prefix}/`)
    && !notesInside(prefix).some(pattern => fits(pattern.split('/'), normalized.slice(prefix.length + 1).split('/')))))
}

/** Whether a walk can pass a folder by: it is excluded and no note can be in it. */
export function isFolderSyncSkippedBlock(path: string, prefixes: string[]): boolean {
  const folder = normalizePrefix(path)
  if (!folder) return false
  return prefixes.some(prefix => (folder === prefix && notesInside(prefix).length === 0) || (folder.startsWith(`${prefix}/`)
    && !notesInside(prefix).some(pattern => fits(pattern.split('/'), folder.slice(prefix.length + 1).split('/'), true))))
}

/** The prefixes with no notes inside: all that a walk which knows only prefixes may pass by. */
export function getSyncSkippedPathPrefixesBlock(): string[] {
  return getSyncExcludedPathPrefixes().filter(prefix => notesInside(prefix).length === 0)
}

function readNotes(): Record<string, string[]> {
  const raw = getJsonStorageItem<unknown>(STORAGE_KEYS.vaultSyncExcludedNotes, {})
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, string[]> : {}
}

// Asked for every file of a walk, so what is stored is taken apart once.
let taken: { raw: string | null; notes: Record<string, string[]> } | null = null
function notesInside(prefix: string): string[] {
  const raw = getStorageItem(STORAGE_KEYS.vaultSyncExcludedNotes)
  if (taken?.raw !== raw) taken = { raw, notes: readNotes() }
  return taken!.notes[prefix] ?? notesInTabDataFolderBlock(prefix)
}

/** Whether a path's names fit a pattern's. `isStart`: whether something below them still could. */
function fits(pattern: string[], names: string[], isStart = false): boolean {
  if (names.length === 0) return isStart ? pattern.length > 0 : pattern.length === 0
  if (pattern.length === 0) return false
  if (pattern[0] === '**') return fits(pattern.slice(1), names, isStart) || fits(pattern, names.slice(1), isStart)
  return nameFits(pattern[0], names[0]) && fits(pattern.slice(1), names.slice(1), isStart)
}
function nameFits(pattern: string, name: string): boolean {
  const [start, ...rest] = pattern.toLowerCase().split('*')
  const end = rest.pop()
  if (end === undefined) return name.toLowerCase() === start
  let left = name.toLowerCase()
  if (!left.startsWith(start) || !left.endsWith(end) || left.length < start.length + end.length) return false
  left = left.slice(start.length, left.length - end.length)
  return rest.every(part => { const at = left.indexOf(part); left = left.slice(at + part.length); return at >= 0 })
}
