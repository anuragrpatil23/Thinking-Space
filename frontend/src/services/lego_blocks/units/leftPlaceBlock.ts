// The note that was on screen when the app was left. iOS ends an app in the background without a word,
// and the next start would open Home with the note gone from sight. Written on the way out and taken
// away on the way back: an app that ended in front of the person (a crash) starts on Home, never on
// the note that may have ended it. But for words that are in no file yet: those come back (unwrittenDraftBlock.ts).

import { STORAGE_KEYS, getJsonStorageItem, removeStorageItemBlock, setJsonStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

/** One sitting with its interruptions: a call, a meeting, a meal. After it, one comes for something else. */
export const LEFT_PLACE_LASTS_MS_BLOCK = 4 * 60 * 60 * 1000

interface LeftPlaceBlock { route: string; note: string | null; at: number }

/** The file New Note has open: its address does not say it. */
let openNote: string | null = null
export function sayOpenNoteBlock(path: string | null): void { openNote = path }

/** The file New Note is to open with, once. */
let noteToOpen: string | null = null
export const noteToOpenBlock = (): string | null => noteToOpen
export function noteWasOpenedBlock(): void { noteToOpen = null }

/** The draft whose words belong in that note, when it was never written: New Note puts them in, once. */
let draftToOpen: string | null = null
export const draftToOpenBlock = (): string | null => draftToOpen
export function draftWasOpenedBlock(): void { draftToOpen = null }
export function openOnDraftBlock(draft: { id: string; targetPath: string }): void {
  noteToOpen = draft.targetPath
  draftToOpen = draft.id
}

export const NEW_NOTE_ROUTE_BLOCK = '/new-thought'
export const isNewNoteRouteBlock = (route: string): boolean => route.split('?')[0] === NEW_NOTE_ROUTE_BLOCK

/** Only a note, or a document in Files: any other page is as quickly opened as left. */
function isNoteRoute(route: string): boolean {
  const [path, search = ''] = route.split('?')
  return path === NEW_NOTE_ROUTE_BLOCK || (path === '/thinking-space' && Boolean(new URLSearchParams(search).get('file')))
}

export function leavePlaceBlock(route: string, now = Date.now()): void {
  if (!isNoteRoute(route)) return stayedBlock()
  setJsonStorageItem(STORAGE_KEYS.leftPlace, { route, note: route.startsWith('/new-thought') ? openNote : null, at: now } satisfies LeftPlaceBlock)
}

/** The app is in front again, or was started: what was left is no longer left. */
export function stayedBlock(): void { removeStorageItemBlock(STORAGE_KEYS.leftPlace) }

/** At a start: the address to go back to, or null. */
export function comeBackBlock(now = Date.now()): string | null {
  const left = getJsonStorageItem<LeftPlaceBlock | null>(STORAGE_KEYS.leftPlace, null)
  stayedBlock()
  if (!left || typeof left.route !== 'string' || !isNoteRoute(left.route) || !(now - left.at < LEFT_PLACE_LASTS_MS_BLOCK)) return null
  noteToOpen = typeof left.note === 'string' ? left.note : null
  return left.route
}
