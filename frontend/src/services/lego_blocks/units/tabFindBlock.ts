// What a personal tab offers to the app's search (⌘K), and how that is ranked beside notes and pages.
//
// A tab names a small file in `find` of its tab.tsx. ⌘K fetches and runs it at the first letter typed,
// never at startup, and without opening the tab. Not for searching inside the tab: that is the tab's own.

import { foldSearchTextBlock } from './vaultSearchWordsBlock'
import { rankVaultSearchBlock, type VaultSearchDoc } from './vaultSearchRankBlock'

/** One thing a tab holds that the person would look for by its words. */
export interface TabFindItemBlock {
  title: string
  /** Where it belongs, in a few words, under the title. It is searched too. */
  description?: string
  /** What else it can be found by: its text, notes, tags. */
  text?: string
  /** When it last changed, `2026-12-23` or a full ISO moment: of two that match as well, the later comes first. */
  at?: string
  /** Where the tab opens to show it, as the tab keeps it with useTabPlaceBlock. Each thing has its own. */
  place: unknown
}

export interface TabFindBlock {
  items: TabFindItemBlock[]
  /** Vault folders whose files are these same things: the search then shows the thing and leaves its file out. */
  recordFolders?: string[]
}

/** What `find` in tab.tsx leads to: reads what is there now, and asks nothing of the web. */
export type TabFindReaderBlock = () => Promise<TabFindBlock>

/** A tab's things, made ready once so that a letter typed only compares. */
export interface TabFindIndexBlock {
  tabId: string
  items: TabFindItemBlock[]
  docs: VaultSearchDoc[]
  recordFolders: string[]
}

export interface TabFindHitBlock {
  tabId: string
  item: TabFindItemBlock
  score: number
}

/** With names that match equally well, the note comes first. More than recency can give (8), less than a better match. */
const NOTE_FIRST = 10

export function indexTabFindBlock(tabId: string, { items, recordFolders = [] }: TabFindBlock): TabFindIndexBlock {
  return {
    tabId,
    items,
    recordFolders: recordFolders.map(folder => `${folder.replace(/\/+$/, '')}/`),
    docs: items.map(({ title, description, text, at }, index) => ({
      path: String(index),
      kind: 'file',
      name: foldSearchTextBlock(title),
      title: '',
      tags: '',
      folder: '',
      content: foldSearchTextBlock(`${description ?? ''}\n${text ?? ''}`),
      mtime: (at && Date.parse(at) / 1000) || 0,
    })),
  }
}

/** The best matches of every tab, on the scale notes are scored on. */
export function rankTabFindBlock(indexes: readonly TabFindIndexBlock[], query: string, limit: number): TabFindHitBlock[] {
  return indexes
    .flatMap(({ tabId, items, docs }) => rankVaultSearchBlock(docs, query, { limit }).hits
      .map(hit => ({ tabId, item: items[Number(hit.path)], score: hit.score - NOTE_FIRST })))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

/** Whether a file is the record of something a tab already offers. */
export function isTabFindRecordBlock(indexes: readonly TabFindIndexBlock[], path: string): boolean {
  return indexes.some(({ recordFolders }) => recordFolders.some(folder => path.startsWith(folder)))
}
