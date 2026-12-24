// The folders a note can go to: put together from a project and the note's kind,
// and the lists of ones used, picked and suggested, kept on this device. No React,
// no vault. Which is chosen now is `useNoteDestinationBlock`.

import {
  NOTE_KINDS_BLOCK,
  noteKindFolderBlock,
  readJsonStorageBlock,
  writeJsonStorageBlock,
} from '@/services/lego_blocks/units/noteComposerBlock'

export const DESTINATION_RECENTS_KEY_BLOCK = 'ltm-new-note-destination-recents'
/** Folders picked by hand in the composer's Explorer, newest first — distinct
 *  from the recents above, which are written on *save* and therefore full of
 *  places the composer sent you rather than places you went looking for.
 *
 *  This is the list the settings panel shows, because it is the answer to the
 *  one question project + note type cannot answer: the sub-area inside a project
 *  (`operations/sfw/airms/meetings`) that you found once and want back. */
export const BROWSED_DESTINATIONS_KEY_BLOCK = 'ltm-new-note-browsed-destinations'
/** Enough to hold the handful of odd corners a vault has, short enough that the
 *  list stays scannable without a search field. */
export const BROWSED_DESTINATIONS_LIMIT_BLOCK = 6
export const LEGACY_QUICK_DESTINATIONS_KEY_BLOCK = 'ltm-new-note-quick-destinations'
export const DESTINATION_USAGE_COUNTS_KEY_BLOCK = 'ltm-new-note-destination-usage-counts'
/** Where a note goes before you have said anything about where it goes: the
 *  vault root, which the `thought` kind's suffix then turns into `thoughts/`.
 *
 *  It used to be `['lifeblood_systems', 'sfdl']` — one user's project folder,
 *  hardcoded into shipped source, which on any other vault names a folder that
 *  does not exist. Empty is the honest default: no project chosen yet. */
export const DEFAULT_BASE_PATH_BLOCK: string[] = []

// ---------------------------------------------------------------------------
// Path segments
// ---------------------------------------------------------------------------

export function normalizeSegmentsBlock(value: unknown): string[] {
  const parts = Array.isArray(value)
    ? value.flatMap(segment => (typeof segment === 'string' ? segment.split('/') : []))
    : (typeof value === 'string' ? value.split('/') : [])
  return parts
    .map(segment => segment.trim())
    .filter(Boolean)
}

function endsWithSegments(path: string[], suffix: string[]): boolean {
  if (suffix.length === 0) return true
  if (path.length < suffix.length) return false
  const offset = path.length - suffix.length
  for (let index = 0; index < suffix.length; index += 1) {
    if (path[offset + index] !== suffix[index]) return false
  }
  return true
}

/** Append `suffix` unless `path` already ends with it — so selecting the
 *  same folder twice doesn't yield `.../thoughts/thoughts`. */
export function withSuffixBlock(path: string[], suffix: string[]): string[] {
  return endsWithSegments(path, suffix) ? [...path] : [...path, ...suffix]
}

/** `path` without `suffix`, when it ends with it. */
export function withoutSuffixBlock(path: string[], suffix: string[]): string[] {
  return endsWithSegments(path, suffix) ? path.slice(0, path.length - suffix.length) : [...path]
}

// ---------------------------------------------------------------------------
// Projects as destinations
// ---------------------------------------------------------------------------

/** A project offered as a destination base — the project half of the
 *  `<project>/<kind folder>` path the composer has always built. */
export interface ProjectDestinationBlock {
  key: string
  name: string
  group: string
  /** Vault-relative segments. Never empty. */
  segments: string[]
}

/** The first vault-relative root a project has, or `null` when it has none.
 *
 *  A project may be rooted entirely outside the vault — Mount Sinai's only root
 *  is a code checkout under `~/Documents`, and the Vault project has no roots at
 *  all. Those are perfectly good projects for activity attribution and useless
 *  as note destinations, so they are filtered out here rather than listed and
 *  broken on click. */
export function vaultRelativeProjectRootBlock(roots: readonly string[]): string[] | null {
  for (const root of roots) {
    if (root.startsWith('/')) continue
    const segments = normalizeSegmentsBlock(root)
    if (segments.length > 0) return segments
  }
  return null
}

export function projectDestinationsBlock(
  projects: ReadonlyArray<{ key: string; name: string; group: string; roots: string[] }>,
): ProjectDestinationBlock[] {
  const out: ProjectDestinationBlock[] = []
  for (const project of projects) {
    const segments = vaultRelativeProjectRootBlock(project.roots)
    if (!segments) continue
    out.push({
      key: project.key,
      name: project.name.trim() || project.key,
      group: project.group.trim(),
      segments,
    })
  }
  return out
}

/** Which project a destination base belongs to, by longest-prefix match — the
 *  same rule the activity registry resolves session cwds with, so a base deep
 *  inside a project (`operations/sfw/airms/meetings`, reached via Explorer)
 *  still lights up its project rather than reading as unfiled. */
export function projectForSegmentsBlock(
  destinations: readonly ProjectDestinationBlock[],
  segments: readonly string[],
): ProjectDestinationBlock | null {
  let best: ProjectDestinationBlock | null = null
  for (const destination of destinations) {
    if (destination.segments.length > segments.length) continue
    if (best && destination.segments.length <= best.segments.length) continue
    let matches = true
    for (let index = 0; index < destination.segments.length; index += 1) {
      if (destination.segments[index] !== segments[index]) { matches = false; break }
    }
    if (matches) best = destination
  }
  return best
}

/** Quick destinations that the project + note-type picker cannot reproduce, as
 *  plain paths — the ones worth keeping as recents when the concept goes away.
 *
 *  A quick destination was a whole path snapshot, and most of them were a user
 *  hand-rebuilding `<project>/<kind folder>` because there was no way to say it
 *  structurally ("sfdl thoughts", "F9 thoughts"). Those are reproduced exactly
 *  by the new picker and need no memorial. What is *not* reproducible is a
 *  sub-area inside a project ("sfw airms meetings" →
 *  `operations/sfw/airms/meetings`), and dropping those silently would delete a
 *  roamed preference the user would only miss a week later. */
export function unreachableQuickDestinationPathsBlock(
  quickDestinations: ReadonlyArray<{ pathSegments: string[] }>,
  destinations: readonly ProjectDestinationBlock[],
): string[] {
  const reachable = new Set<string>()
  for (const destination of destinations) {
    reachable.add(destination.segments.join('/'))
    for (const { id } of NOTE_KINDS_BLOCK) {
      reachable.add(withSuffixBlock(destination.segments, normalizeSegmentsBlock(noteKindFolderBlock(id))).join('/'))
    }
  }
  const out: string[] = []
  const seen = new Set<string>()
  for (const quick of quickDestinations) {
    const path = normalizeSegmentsBlock(quick.pathSegments).join('/')
    if (!path || reachable.has(path) || seen.has(path)) continue
    seen.add(path)
    out.push(path)
  }
  return out
}

// ---------------------------------------------------------------------------
// Lists kept on this device
// ---------------------------------------------------------------------------

export function readLegacyQuickDestinationsBlock(): Array<{ pathSegments: string[] }> {
  return readJsonStorageBlock<Array<{ id: string; label: string; pathSegments: string[] }>>(
    LEGACY_QUICK_DESTINATIONS_KEY_BLOCK,
    [],
  )
    .map(destination => ({ ...destination, pathSegments: normalizeSegmentsBlock(destination.pathSegments) }))
    .filter(destination => destination.id && destination.label.trim() && destination.pathSegments.length > 0)
}

export function clearLegacyQuickDestinationsBlock(): void {
  try {
    localStorage.removeItem(LEGACY_QUICK_DESTINATIONS_KEY_BLOCK)
  } catch {
    // Ignore storage failures in restricted runtimes.
  }
}

export function readDestinationUsageCountsBlock(): Record<string, number> {
  const parsed = readJsonStorageBlock<Record<string, number>>(DESTINATION_USAGE_COUNTS_KEY_BLOCK, {})
  const normalized: Record<string, number> = {}
  for (const [path, count] of Object.entries(parsed)) {
    const cleanedPath = normalizeSegmentsBlock(path).join('/')
    if (!cleanedPath) continue
    if (!Number.isFinite(count) || count <= 0) continue
    normalized[cleanedPath] = Math.round(count)
  }
  return normalized
}

/** Save-recents off storage as flat paths, newest first. Stored as segment
 *  arrays by `addRecentFolderBlock`, which is the shape the old cascading picker wanted. */
export function readRecentDestinationsBlock(): string[] {
  return readJsonStorageBlock<string[][]>(DESTINATION_RECENTS_KEY_BLOCK, [])
    .map(segments => (Array.isArray(segments) ? segments.filter(Boolean).join('/') : ''))
    .filter(Boolean)
    .slice(0, 5)
}

/** Folders picked by hand in Explorer, newest first. Same storage shape as the
 *  save-recents above, different question: this one is "where did I go looking",
 *  which is what the settings panel offers now that the project is picked from
 *  the path itself. */
export function readBrowsedDestinationsBlock(): string[] {
  return readJsonStorageBlock<string[][]>(BROWSED_DESTINATIONS_KEY_BLOCK, [])
    .map(segments => (Array.isArray(segments) ? segments.filter(Boolean).join('/') : ''))
    .filter(Boolean)
    .slice(0, BROWSED_DESTINATIONS_LIMIT_BLOCK)
}

export function writeDestinationUsageCountsBlock(counts: Record<string, number>): void {
  writeJsonStorageBlock(DESTINATION_USAGE_COUNTS_KEY_BLOCK, counts)
}

export function topUsedDestinationsBlock(
  counts: Record<string, number>,
  limit = 5,
): Array<{ path: string; count: number }> {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([path, count]) => ({ path, count }))
}

/** The folder picker's one list of shortcuts. It replaced three (Recent, Most
 *  used, and a second Recent) that overlapped four rows in five (2026-10-29).
 *  The current folder leads — it is where you are — then everything else by
 *  recency and frequency together, so a folder that is both outranks one that
 *  is only either. */
export function suggestedFoldersBlock(options: {
  current: string
  recent: string[]
  mostUsed: string[]
  browsed: string[]
  limit?: number
}): string[] {
  const limit = options.limit ?? 5
  const scores = new Map<string, number>()
  const add = (paths: string[], weight: number) => {
    paths.forEach((path, index) => {
      if (!path) return
      scores.set(path, (scores.get(path) ?? 0) + weight * (paths.length - index) / paths.length)
    })
  }
  add(options.recent, 1)
  add(options.mostUsed, 1)
  add(options.browsed, 0.5)
  const ranked = [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([path]) => path)
    .filter(path => path !== options.current)
  return (options.current ? [options.current, ...ranked] : ranked).slice(0, limit)
}
