// Vault search ranking — the one scorer behind every vault search surface.
//
// Every query token must land somewhere (AND; words such as "the" may be missing), and where it lands sets its
// worth: a file's own name beats its title, which beats its tags, its folder
// path, and finally its indexed content. Within a field, an exact or prefix
// hit beats a word-start hit beats a plain substring. Two deliberate limits,
// both learned from junk hits on the real vault:
//   - Content only matches at a word start, like the full-text index —
//     "mission" must not match "permission" or "transmission".
//   - Abbreviations ("ideafac" → idea-factory) count only on names, and only
//     as 2+-letter prefixes of consecutive words. Letter-scatter of any looser kind
//     matched "mission" to m-i-s-s-i-ng-c-o-n-cept (2026-10-16).
//
// Pure and synchronous: docs are lowercased and stripped of accents once by the
// caller (foldSearchTextBlock), so a
// keystroke over ~25k docs is a few string scans each.

import { tokenizeFullTextBlock } from './fullTextTokenizeBlock'
import { recencyRankBoostBlock } from './fuzzySearchBlock'
import { isImageDocumentPathBlock } from './imageDocumentPathBlock'
import { foldSearchTextBlock } from './vaultSearchWordsBlock'

export type VaultSearchReason = 'name' | 'title' | 'tags' | 'folder' | 'content'

export interface VaultSearchDoc {
  /** Vault-relative path, original case. */
  path: string
  kind: 'file' | 'folder'
  /** All of these through foldSearchTextBlock. The file stem (no extension) or folder name. */
  name: string
  /** The note title; '' when none or same as name. */
  title: string
  /** The tags, space-joined. */
  tags: string
  /** The parent folder path. */
  folder: string
  /** The indexed text (title, tags, excerpt, metadata). */
  content: string
  mtime: number
  /** Machine-written by the app (AI Activity data): still findable, ranked
   *  below the user's own notes. */
  generated?: boolean
}

export interface VaultSearchHit {
  path: string
  kind: 'file' | 'folder'
  score: number
  reason: VaultSearchReason
}

export interface VaultSearchRanking {
  hits: VaultSearchHit[]
  /** Matches before the limit was applied. */
  total: number
}

const FIELD_WEIGHT: Record<VaultSearchReason, number> = {
  name: 1,
  title: 0.9,
  tags: 0.6,
  folder: 0.35,
  content: 0.2,
}

/** What a new file (8) and a short name (10) can add: a picture never comes before a note that matches as well. */
const PICTURE_STANDS_BACK = 18

const BOUNDARY = /[\s/_.\-()[\]]/

/** How well one token sits in one field: 0 = absent. */
type FieldMode = 'name' | 'text' | 'content'

/** Can `token` be spelled by prefixes (2+ letters each) of consecutive words,
 *  from word `wi`? Single letters would let initials spell anything:
 *  "idea" from i-did-eat-a-lot. */
function spellsByWordPrefixes(token: string, ti: number, words: string[], wi: number): boolean {
  if (ti === token.length) return true
  if (wi >= words.length) return false
  const word = words[wi]
  let common = 0
  while (common < word.length && ti + common < token.length && word[common] === token[ti + common]) common++
  for (let take = common; take >= 2; take--) {
    if (spellsByWordPrefixes(token, ti + take, words, wi + 1)) return true
  }
  return false
}

/** How well one token sits in one field: 0 = absent. */
function tokenFieldScore(token: string, field: string, mode: FieldMode): number {
  if (!field) return 0
  if (field === token) return 100
  const at = field.indexOf(token)
  if (at === 0) return 80
  if (at > 0) {
    // Prefer a hit that starts a word over one buried mid-word.
    for (let i = at; i !== -1; i = field.indexOf(token, i + 1)) {
      if (BOUNDARY.test(field[i - 1])) return 70
    }
    return mode === 'content' ? 0 : 50
  }
  // Some word has to begin with its first two letters; most names are out here, before they are taken apart.
  if (mode !== 'name' || token.length < 3 || !field.includes(token.slice(0, 2))) return 0
  const words = field.split(BOUNDARY).filter(Boolean)
  for (let start = 0; start < words.length - 1; start++) {
    if (spellsByWordPrefixes(token, 0, words, start)) return 20
  }
  return 0
}

/** Per query token, the notes whose full text contains it (from the index). */
export type VaultSearchContentHits = ReadonlyMap<string, ReadonlySet<string>>

/** How a query splits into tokens — shared so callers can look tokens up. */
export function vaultSearchTokensBlock(query: string): string[] {
  return typedWordsBlock(query).map(foldSearchTextBlock)
}

/** The words as typed, accents kept: the full-text index has them so. */
export function typedWordsBlock(query: string): string[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const bare = words.map(word => word.replace(/^[#"'“”‘’(]+|["'“”‘’),;:!?.]+$/g, '')).filter(Boolean)
  return bare.length > 0 ? bare : words
}

/** The words a note has to have: all but those the index leaves out ("the", "of"), unless there are only such. */
export function neededSearchWordsBlock(tokens: readonly string[]): Set<string> {
  const needed = tokens.filter(token => token.length > 1 && (tokenizeFullTextBlock(token).length > 0 || /\d/.test(token)))
  return new Set(needed.length > 0 ? needed : tokens)
}

const asWords = (text: string) => text.replace(/[-_/.]+/g, ' ')

function scoreDoc(
  doc: VaultSearchDoc,
  tokens: string[],
  phrase: string,
  needed: ReadonlySet<string>,
  mayMiss: number,
  contentHits: VaultSearchContentHits | undefined,
): { score: number; reason: VaultSearchReason } | null {
  const byField: Record<VaultSearchReason, number> = { name: 0, title: 0, tags: 0, folder: 0, content: 0 }
  let score = 0
  let missing = 0
  for (const token of tokens) {
    let best = 0
    let bestField: VaultSearchReason = 'content'
    const consider = (field: VaultSearchReason, text: string, mode: FieldMode) => {
      const s = tokenFieldScore(token, text, mode) * FIELD_WEIGHT[field]
      if (s > best) { best = s; bestField = field }
    }
    consider('name', doc.name, 'name')
    consider('title', doc.title, 'text')
    // "the" is worth something in a name and nothing anywhere else.
    if (!needed.has(token)) {
      score += best
      byField[bestField] += best
      continue
    }
    consider('tags', doc.tags, 'text')
    consider('folder', doc.folder, 'text')
    // Content only matters when nothing better matched this token. The full
    // text index counts as a mid-word-strength hit; the cached excerpt as-is.
    if (best < 20) {
      if (contentHits?.get(token)?.has(doc.path)) {
        const s = 50 * FIELD_WEIGHT.content
        if (s > best) { best = s; bestField = 'content' }
      }
      consider('content', doc.content, 'content')
    }
    if (best === 0) {
      if (++missing > mayMiss) return null
      continue
    }
    score += best
    byField[bestField] += best
  }
  // The whole phrase reading straight through the name or title.
  if (tokens.length > 1 && byField.name + byField.title > 0) {
    const name = asWords(doc.name)
    const title = asWords(doc.title)
    if (name.includes(phrase)) score += name === phrase ? 60 : 40
    else if (title.includes(phrase)) score += title === phrase ? 50 : 30
  }
  // Short names and shallow paths are more likely the thing being looked for.
  score -= Math.min(10, doc.name.length * 0.05)
  score -= doc.folder ? doc.folder.split('/').length * 0.5 : 0
  if (doc.generated) score -= 35
  if (doc.kind === 'file' && isImageDocumentPathBlock(doc.path)) score -= PICTURE_STANDS_BACK
  score += recencyRankBoostBlock(doc.mtime)

  let reason: VaultSearchReason = 'name'
  let top = -1
  for (const field of Object.keys(byField) as VaultSearchReason[]) {
    if (byField[field] > top) { top = byField[field]; reason = field }
  }
  return { score, reason }
}

export function rankVaultSearchBlock(
  docs: readonly VaultSearchDoc[],
  query: string,
  options: { limit?: number; scope?: string; kind?: 'file' | 'folder'; contentHits?: VaultSearchContentHits; mayMiss?: number } = {},
): VaultSearchRanking {
  const tokens = vaultSearchTokensBlock(query)
  const phrase = asWords(tokens.join(' '))
  const needed = neededSearchWordsBlock(tokens)
  if (tokens.length === 0) return { hits: [], total: 0 }
  const scope = options.scope ? `${options.scope.replace(/\/+$/, '')}/` : ''

  const hits: VaultSearchHit[] = []
  for (const doc of docs) {
    if (scope && !doc.path.startsWith(scope)) continue
    if (options.kind && doc.kind !== options.kind) continue
    const scored = scoreDoc(doc, tokens, phrase, needed, options.mayMiss ?? 0, options.contentHits)
    if (scored) hits.push({ path: doc.path, kind: doc.kind, ...scored })
  }
  hits.sort((a, b) => b.score - a.score || (a.path < b.path ? -1 : 1))
  const limit = options.limit ?? hits.length
  return { hits: hits.slice(0, limit), total: hits.length }
}

/** Whether a word is anywhere at all, in a name or in a text. */
export function isSearchWordKnownBlock(docs: readonly VaultSearchDoc[], token: string): boolean {
  const needed = new Set([token])
  return docs.some(doc => scoreDoc(doc, [token], token, needed, 0, undefined) !== null)
}

/** A folder's listing in the filtered tree — names, sorted folders-then-files. */
export interface VaultSearchTreeNode {
  folders: string[]
  files: string[]
}

export interface VaultSearchTree {
  /** Folder path ('' = root) → the children that lead to a hit. */
  nodes: Map<string, VaultSearchTreeNode>
  /** Folders that matched by their own name — shown whole, not filtered. */
  matchedFolders: Set<string>
}

/**
 * Lay hits out as a tree: every ancestor of a hit becomes a listing holding
 * just the branches that lead to hits. A folder that matched by name appears
 * in its parent's listing but gets no listing of its own — the explorer shows
 * its real contents, unfiltered, when it is opened.
 */
export function buildVaultSearchTreeBlock(hits: readonly VaultSearchHit[]): VaultSearchTree {
  const sets = new Map<string, { folders: Set<string>; files: Set<string> }>()
  const matchedFolders = new Set<string>()
  const listing = (path: string) => {
    let entry = sets.get(path)
    if (!entry) {
      entry = { folders: new Set(), files: new Set() }
      sets.set(path, entry)
    }
    return entry
  }

  for (const hit of hits) {
    if (hit.kind === 'folder') matchedFolders.add(hit.path)
    const segments = hit.path.split('/')
    let parent = ''
    for (let i = 0; i < segments.length; i++) {
      const name = segments[i]
      const isLeaf = i === segments.length - 1
      if (isLeaf && hit.kind === 'file') listing(parent).files.add(name)
      else listing(parent).folders.add(name)
      parent = parent ? `${parent}/${name}` : name
    }
  }

  const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  const nodes = new Map<string, VaultSearchTreeNode>()
  for (const [path, entry] of sets) {
    nodes.set(path, { folders: [...entry.folders].sort(byName), files: [...entry.files].sort(byName) })
  }
  return { nodes, matchedFolders }
}
