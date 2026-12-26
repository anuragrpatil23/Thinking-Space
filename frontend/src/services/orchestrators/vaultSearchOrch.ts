// Vault search workflow — the one engine every vault search surface asks.
//
// The corpus is built from the IndexedDB index cache (no disk walk): every
// markdown path, every non-markdown file name, every folder those imply, and
// each note's title/tags/indexed text. Built once on first query, then reused
// until a sync ends (vaultIndexChangedBlock) and something was written to the
// cache since the build. Works the same on desktop, iPhone and web, since all
// three keep that cache.
//
// Full text over note bodies comes from fullTextIndexOrch (the shared index
// the Mac writes into the vault) and feeds the ranker's content field.

import { followHiddenFoldersBlock, isInHiddenFolderBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'
import {
  getNodeSearchSummaries,
  getVaultAssetIndexRecords,
  getVaultFileIndexRecords,
  onCacheTablesWrittenBlock,
} from '@/services/lego_blocks/integrations/dbBlock'
import { onVaultIndexChangedBlock } from '@/services/lego_blocks/units/vaultIndexChangedBlock'
import { isAppGeneratedVaultPathBlock } from '@/services/lego_blocks/integrations/vaultGitignoreBlock'
import { foldSearchTextBlock, nearestSearchWordBlock, writtenDateBlock } from '@/services/lego_blocks/units/vaultSearchWordsBlock'
import {
  isSearchWordKnownBlock,
  neededSearchWordsBlock,
  rankVaultSearchBlock,
  typedWordsBlock,
  vaultSearchTokensBlock,
  type VaultSearchDoc,
  type VaultSearchRanking,
} from '@/services/lego_blocks/units/vaultSearchRankBlock'

// The full-text reader (and its writer) load with the first search, not at
// startup (Startup Performance contract).
type FullTextModule = typeof import('@/services/orchestrators/fullTextIndexOrch')
let _fullText: Promise<FullTextModule> | null = null
const fullText = () => (_fullText ??= import('@/services/orchestrators/fullTextIndexOrch'))
const resetFullText = () => { void _fullText?.then(m => m.resetFullTextReaderOrch()) }

let _corpus: Promise<VaultSearchDoc[]> | null = null
/** The cache was written to, here or in another window, since `_corpus` began
 *  building. Most syncs run on a window focus and write nothing. */
let _corpusOutdated = false
let _watchingCache = false
const _staleListeners = new Set<() => void>()

onVaultIndexChangedBlock(() => {
  if (!_corpus) return
  if (_corpusOutdated) _corpus = null
  // Always: the full-text index can arrive from another device through iCloud,
  // in a hidden folder no vault walk reports, so a sync that wrote nothing is
  // no sign that it is the same.
  resetFullText()
  for (const listener of _staleListeners) listener()
})

followHiddenFoldersBlock(() => {
  _corpus = null
  for (const listener of _staleListeners) listener()
})

const isHidden = (path: string) => path.startsWith('.') || path.includes('/.')

function stemOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

async function buildCorpus(): Promise<VaultSearchDoc[]> {
  const [markdown, assets, notes] = await Promise.all([
    getVaultFileIndexRecords(),
    getVaultAssetIndexRecords(),
    getNodeSearchSummaries(),
  ])
  const noteByPath = new Map(notes.map(n => [n.filePath, n]))
  const docs: VaultSearchDoc[] = []
  const folders = new Map<string, number>()

  for (const file of [...markdown, ...assets]) {
    if (isHidden(file.path) || isInHiddenFolderBlock(file.path)) continue
    const cut = file.path.lastIndexOf('/')
    const folder = cut > 0 ? file.path.slice(0, cut) : ''
    const name = foldSearchTextBlock(stemOf(file.path.slice(cut + 1)))
    const note = noteByPath.get(file.path)
    const title = foldSearchTextBlock(note?.title ?? '')
    docs.push({
      path: file.path,
      kind: 'file',
      name,
      title: title === name ? '' : title,
      tags: note ? foldSearchTextBlock(note.tags.join(' ')) : '',
      folder: foldSearchTextBlock(folder),
      content: foldSearchTextBlock(note?.searchText ?? ''),
      mtime: file.mtime,
      generated: isAppGeneratedVaultPathBlock(file.path),
    })
    // Every ancestor is a folder doc, dated by its newest file.
    let dir = folder
    while (dir) {
      const seen = folders.get(dir)
      if (seen !== undefined && seen >= file.mtime) break
      folders.set(dir, Math.max(seen ?? 0, file.mtime))
      const up = dir.lastIndexOf('/')
      dir = up > 0 ? dir.slice(0, up) : ''
    }
  }

  for (const [path, mtime] of folders) {
    const cut = path.lastIndexOf('/')
    docs.push({
      path,
      kind: 'folder',
      name: foldSearchTextBlock(path.slice(cut + 1)),
      title: '',
      tags: '',
      folder: cut > 0 ? foldSearchTextBlock(path.slice(0, cut)) : '',
      content: '',
      mtime,
      generated: isAppGeneratedVaultPathBlock(path),
    })
  }
  return docs
}

function corpus(): Promise<VaultSearchDoc[]> {
  if (!_corpus) {
    if (!_watchingCache) {
      _watchingCache = true
      onCacheTablesWrittenBlock(['nodes', 'files', 'assets'], () => { _corpusOutdated = true })
    }
    _corpusOutdated = false
    const build = buildCorpus()
    _corpus = build
    build.catch(() => { if (_corpus === build) _corpus = null })
  }
  return _corpus
}

export interface VaultSearchOptions {
  /** Only paths under this folder. */
  scope?: string
  /** Only files, or only folders. */
  kind?: 'file' | 'folder'
  limit?: number
}

/** A few MB of docs is fine while searching, not forever — iOS kills
 *  WebContent on memory, so the corpus goes once searching stops. */
const IDLE_RELEASE_MS = 2 * 60_000
let _releaseTimer: ReturnType<typeof setTimeout> | null = null

function scheduleRelease(): void {
  if (_releaseTimer !== null) clearTimeout(_releaseTimer)
  _releaseTimer = setTimeout(() => {
    _releaseTimer = null
    _corpus = null
    resetFullText()
  }, IDLE_RELEASE_MS)
}

export async function searchVaultOrch(query: string, options: VaultSearchOptions = {}): Promise<VaultSearchRanking> {
  if (!query.trim()) return { hits: [], total: 0 }
  scheduleRelease()
  // Full text comes from the shared on-disk index; when there is none yet,
  // content falls back to each note's cached excerpt.
  const [docs, contentHits] = await Promise.all([corpus(), notesHolding(query, options)])
  const asTyped = rankVaultSearchBlock(docs, query, { ...options, contentHits })
  // A day written out also stands for the note named after it.
  const dated = writtenDateBlock(vaultSearchTokensBlock(query))
  if (dated) return bestOfBoth(asTyped, rankVaultSearchBlock(docs, dated.join(' '), options), options.limit)
  if (asTyped.total > 0) return asTyped
  return searchLoosely(docs, query, options, contentHits)
}

/** Which notes hold each word in their text, by the word without accents. The index has words as they are written, so both are asked. */
async function notesHolding(query: string, options: VaultSearchOptions): Promise<Map<string, Set<string>> | undefined> {
  if (options.kind === 'folder') return undefined
  const typed = typedWordsBlock(query)
  const found = await fullText().then(m => m.lookupFullTextOrch([...new Set([...typed, ...typed.map(foldSearchTextBlock)])])).catch(() => undefined)
  if (!found) return undefined
  const byWord = new Map<string, Set<string>>()
  for (const [word, paths] of found) {
    const folded = foldSearchTextBlock(word)
    const known = byWord.get(folded)
    byWord.set(folded, known ? new Set([...known, ...paths]) : paths)
  }
  return byWord
}

function bestOfBoth(one: VaultSearchRanking, two: VaultSearchRanking, limit = Infinity): VaultSearchRanking {
  const best = new Map(one.hits.map(hit => [hit.path, hit]))
  for (const hit of two.hits) if (hit.score > (best.get(hit.path)?.score ?? -Infinity)) best.set(hit.path, hit)
  const hits = [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit)
  return { hits, total: Math.max(one.total, two.total, best.size) }
}

/** Nothing has every word. First each word that is nowhere is taken as misspelled; then a note may lack up to half of them. */
async function searchLoosely(docs: VaultSearchDoc[], query: string, options: VaultSearchOptions, contentHits: Map<string, Set<string>> | undefined): Promise<VaultSearchRanking> {
  const tokens = vaultSearchTokensBlock(query)
  const needed = neededSearchWordsBlock(tokens)
  const isNowhere = (token: string) => needed.has(token) && !contentHits?.get(token)?.size && !isSearchWordKnownBlock(docs, token)
  const words = tokens.map(token => (isNowhere(token) && nearestSearchWordBlock(token, nameWordsOf(docs))) || token)
  const corrected = words.join(' ')
  const isCorrected = corrected !== tokens.join(' ')
  const hits = isCorrected ? await notesHolding(corrected, options) : contentHits
  const ranking = isCorrected ? rankVaultSearchBlock(docs, corrected, { ...options, contentHits: hits }) : { hits: [], total: 0 }
  const count = neededSearchWordsBlock(words).size
  if (ranking.total > 0 || count < 3) return ranking
  return rankVaultSearchBlock(docs, corrected, { ...options, contentHits: hits, mayMiss: Math.floor(count / 2) })
}

const _nameWords = new WeakMap<VaultSearchDoc[], Map<string, number>>()

/** Every word of a name, title or tag, with how often it is there: what a misspelling can be of. Goes when the corpus goes. */
function nameWordsOf(docs: VaultSearchDoc[]): Map<string, number> {
  const known = _nameWords.get(docs)
  if (known) return known
  const words = new Map<string, number>()
  for (const { name, title, tags, generated } of docs) {
    if (generated) continue
    for (const word of `${name} ${title} ${tags}`.split(/[^\p{L}\p{N}]+/u)) if (word.length > 2) words.set(word, (words.get(word) ?? 0) + 1)
  }
  _nameWords.set(docs, words)
  return words
}

/** The user's most recently modified files (app-generated data left out) —
 *  what a search surface shows before anything is typed. */
export async function listRecentVaultFilesOrch(limit: number): Promise<{ path: string; mtime: number }[]> {
  scheduleRelease()
  return (await corpus())
    .filter(doc => doc.kind === 'file' && !doc.generated)
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, limit)
    .map(({ path, mtime }) => ({ path, mtime }))
}

/** Called when a sync makes earlier results stale, so open searches re-run. */
export function onVaultSearchStaleOrch(listener: () => void): () => void {
  _staleListeners.add(listener)
  return () => { _staleListeners.delete(listener) }
}
