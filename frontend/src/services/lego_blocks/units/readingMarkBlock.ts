// A reading mark: a highlight, an underline, or a piece of Pencil ink, in the
// shape every reader stores it. Rules: docs/contracts/HIGHLIGHTS.md.
//
// Pure data and pure functions. Nothing here touches the vault, the DOM, or a
// document format — a PDF, an EPUB and an article all produce the same record,
// and only `loc` differs between them.

export type ReadingMarkSourceKindBlock = 'pdf' | 'epub' | 'markdown' | 'rss'

export interface ReadingMarkSourceBlock {
  /** Never the path: a rename must not orphan the marks. */
  id: string
  kind: ReadingMarkSourceKindBlock
  /** A hint for finding the document again, refreshed on open. */
  path: string
  title?: string
  /** When the document was last known to be at `path`, ms. */
  at?: number
  /** The ids it had before: a note that was known by its path. Review answers are kept under them. */
  was?: string[]
}

/** Where the mark is, in the terms of its format. The quote is the identity;
 *  this is the fast path back to it. */
export interface ReadingMarkLocBlock {
  /** PDF: 1-based page. */
  page?: number
  /** PDF text marks: 8 numbers per quad (TL, TR, BL, BR) in PDF user space. */
  quads?: number[]
  /** EPUB. */
  cfi?: string
  /** Reflowing text: character offsets into the document's text. */
  start?: number
  end?: number
  /** Reflowing ink: the text of the block the strokes are relative to. */
  block?: string
}

export type ReadingMarkStyleBlock = 'highlight' | 'underline' | 'box'

export interface ReadingMarkBlock {
  kind: 'text' | 'ink'
  /** Text marks only. */
  style?: ReadingMarkStyleBlock
  /** Created, ms. */
  at: number
  /** Last change, ms. The merge clock. */
  upd: number
  quote: string
  pre?: string
  post?: string
  loc: ReadingMarkLocBlock
  /** Fraction through the document, 0..1. One sort order for every format. */
  pos?: number
  /** Heading label captured when the mark was made. */
  where?: string
  /** A palette key ('yellow') or '#rrggbb' for a colour that came from elsewhere. */
  color: string
  note?: string
  tags?: string[]
  origin?: 'app' | 'pdf-import'
  /** Tombstone time; 0 = alive. */
  del: number
  /** Ink only: one flat integer array per stroke, `dims` numbers per point
   *  (x, y[, pressure]), in source units multiplied by `unit`. */
  strokes?: number[][]
  dims?: 2 | 3
  unit?: number
  /** Ink only: stroke width in source units. */
  width?: number
}

export interface ReadingMarkFileBlock {
  v: 1
  source: ReadingMarkSourceBlock
  marks: Record<string, ReadingMarkBlock>
  /** Marks of a kind this version does not know. Never shown, always written back. */
  unread?: Record<string, unknown>
  /** What else stands in the file. Always written back. */
  rest?: Record<string, unknown>
}

/** Which of an install's two files a mark belongs in. */
export type ReadingMarkFileKindBlock = 'text' | 'ink'

export const READING_MARKS_DIR_BLOCK = 'reading/highlights'

/** cyrb53: 53 bits, deterministic everywhere, no dependency. Used where two
 *  devices must independently arrive at the same id. */
export function hashReadingMarkTextBlock(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index)
    h1 = Math.imul(h1 ^ code, 2654435761)
    h2 = Math.imul(h2 ^ code, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  const value = 4294967296 * (2097151 & h2) + (h1 >>> 0)
  return value.toString(16).padStart(14, '0')
}

/** The folder name for a source. `raw` is whatever identifies the document in
 *  its own format (a PDF's permanent id, an EPUB identifier, a node key); it is
 *  hashed when it would not make a safe, short folder name. */
export function readingSourceIdBlock(kind: ReadingMarkSourceKindBlock, raw: string): string {
  const trimmed = raw.trim()
  const safe = /^[A-Za-z0-9._-]{1,80}$/.test(trimmed) && !trimmed.startsWith('.')
  return `${kind}-${safe ? trimmed : hashReadingMarkTextBlock(trimmed)}`
}

const CROCKFORD_BLOCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** A ULID: unique across devices without coordination, and sorts by time. */
export function mintReadingMarkIdBlock(now: number = Date.now(), random: () => number = Math.random): string {
  let time = ''
  let remaining = Math.max(0, Math.floor(now))
  for (let index = 0; index < 10; index += 1) {
    time = CROCKFORD_BLOCK[remaining % 32] + time
    remaining = Math.floor(remaining / 32)
  }
  let tail = ''
  for (let index = 0; index < 16; index += 1) {
    tail += CROCKFORD_BLOCK[Math.floor(random() * 32) % 32]
  }
  return time + tail
}

/** The id of a mark brought in from inside a document. Deterministic, so two
 *  devices importing the same annotation produce one mark, and a tombstone for
 *  it keeps blocking the import on every later open. */
export function importedReadingMarkIdBlock(
  sourceId: string,
  page: number,
  coordinates: ArrayLike<number>,
): string {
  const rounded: number[] = []
  for (let index = 0; index < coordinates.length; index += 1) {
    rounded.push(Math.round(coordinates[index] * 10))
  }
  return `imp-${hashReadingMarkTextBlock(`${sourceId}|${page}|${rounded.join(',')}`)}`
}

export function readingMarkFileNameBlock(install: string, kind: ReadingMarkFileKindBlock): string {
  return kind === 'ink' ? `${install}.ink.json` : `${install}.json`
}

/** Reads an install file name, or the iCloud placeholder standing in for one
 *  that has not been downloaded yet. */
export function parseReadingMarkFileNameBlock(
  name: string,
): { install: string; kind: ReadingMarkFileKindBlock; fileName: string } | null {
  const placeholder = /^\.(.+)\.icloud$/.exec(name)
  const fileName = placeholder ? placeholder[1] : name
  const match = /^([0-9a-f]{6,})(\.ink)?\.json$/.exec(fileName)
  if (!match) return null
  return { install: match[1], kind: match[2] ? 'ink' : 'text', fileName }
}

export function readingMarkFileKindBlock(mark: ReadingMarkBlock): ReadingMarkFileKindBlock {
  return mark.kind === 'ink' ? 'ink' : 'text'
}

function isFiniteNumberBlock(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function parseMarkBlock(value: unknown): ReadingMarkBlock | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  if (raw.kind !== 'text' && raw.kind !== 'ink') return null
  if (!isFiniteNumberBlock(raw.upd)) return null
  const loc = raw.loc && typeof raw.loc === 'object' && !Array.isArray(raw.loc)
    ? raw.loc as ReadingMarkLocBlock
    : {}
  const mark: ReadingMarkBlock = {
    ...(raw as unknown as ReadingMarkBlock),
    kind: raw.kind,
    at: isFiniteNumberBlock(raw.at) ? raw.at : raw.upd,
    upd: raw.upd,
    quote: typeof raw.quote === 'string' ? raw.quote : '',
    loc,
    color: typeof raw.color === 'string' && raw.color ? raw.color : 'yellow',
    del: isFiniteNumberBlock(raw.del) ? raw.del : 0,
  }
  if (mark.kind === 'ink' && !Array.isArray(mark.strokes)) return null
  return mark
}

/** Null for anything that is not a mark file. A single bad mark is skipped
 *  rather than taking the rest of the file with it. */
export function parseReadingMarkFileBlock(raw: string): ReadingMarkFileBlock | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const file = parsed as Record<string, unknown>
  const { v: _v, source: from, marks: list, ...rest } = file
  const source = from as Partial<ReadingMarkSourceBlock> | undefined
  if (!source || typeof source.id !== 'string' || typeof source.kind !== 'string') return null
  /* Marks that are not a list of marks: damaged, not empty. */
  if (list !== undefined && (!list || typeof list !== 'object' || Array.isArray(list))) return null
  const marks: Record<string, ReadingMarkBlock> = {}
  const unread: Record<string, unknown> = {}
  for (const [id, value] of Object.entries((list ?? {}) as Record<string, unknown>)) {
    const mark = parseMarkBlock(value)
    if (mark) marks[id] = mark
    else unread[id] = value
  }
  return {
    v: 1,
    source: { ...source, path: typeof source.path === 'string' ? source.path : '' } as ReadingMarkSourceBlock,
    marks,
    ...(Object.keys(unread).length > 0 ? { unread } : {}),
    ...(Object.keys(rest).length > 0 ? { rest } : {}),
  }
}

/** One mark per line, ids in order: the vault is a git repository, and a diff
 *  of this file should show the marks that changed and nothing else. */
export function serializeReadingMarkFileBlock(file: ReadingMarkFileBlock): string {
  const marks: Record<string, unknown> = { ...file.unread, ...file.marks }
  const lines = Object.keys(marks).sort().map((id) => `${JSON.stringify(id)}:${JSON.stringify(marks[id])}`)
  const rest = Object.entries(file.rest ?? {}).map(([key, value]) => `,${JSON.stringify(key)}:${JSON.stringify(value)}`).join('')
  return `{"v":1,"source":${JSON.stringify(file.source)}${rest},"marks":{\n${lines.join(',\n')}\n}}\n`
}

export function emptyReadingMarkFileBlock(source: ReadingMarkSourceBlock): ReadingMarkFileBlock {
  return { v: 1, source, marks: {} }
}

/** Whether `candidate` replaces `current`: newest `upd`, ties to the greater
 *  install id so every device settles on the same copy. */
function winsBlock(
  candidate: { mark: ReadingMarkBlock; install: string },
  current: { mark: ReadingMarkBlock; install: string } | undefined,
): boolean {
  if (!current) return true
  if (candidate.mark.upd !== current.mark.upd) return candidate.mark.upd > current.mark.upd
  return candidate.install > current.install
}

export interface MergedReadingMarkBlock {
  mark: ReadingMarkBlock
  install: string
}

/** Every install's copy of every mark, reduced to one per id. Tombstones are
 *  kept in the result: dropping them here is how a deleted mark comes back. */
export function mergeReadingMarkFilesBlock(
  files: readonly { install: string; file: ReadingMarkFileBlock }[],
): Map<string, MergedReadingMarkBlock> {
  const merged = new Map<string, MergedReadingMarkBlock>()
  for (const { install, file } of files) {
    for (const [id, mark] of Object.entries(file.marks)) {
      const candidate = { mark, install }
      if (winsBlock(candidate, merged.get(id))) merged.set(id, candidate)
    }
  }
  return merged
}

/** Where the document is, of what every device's file says: the one that knew it last. A file from before `at`
 *  was kept knew it when its newest mark was made. */
export function freshestReadingSourceBlock(files: readonly { file: ReadingMarkFileBlock }[]): ReadingMarkSourceBlock | null {
  let best: ReadingMarkSourceBlock | null = null
  let newest = -1
  for (const { file } of files) {
    const at = Math.max(file.source.at ?? 0, ...Object.values(file.marks).map((mark) => mark.upd))
    if (at > newest) { newest = at; best = file.source }
  }
  return best
}

/** Every id the document had, of what all its files say, without the one it has. */
export function formerReadingSourceIdsBlock(files: readonly { file: ReadingMarkFileBlock }[], id: string): string[] {
  const all = files.flatMap(({ file: { source } }) => [source.id, ...(Array.isArray(source.was) ? source.was : [])])
  return [...new Set(all)].filter((former) => former !== id)
}

export interface LiveReadingMarkBlock {
  id: string
  mark: ReadingMarkBlock
}

/** The marks a reader should see, in reading order. */
export function liveReadingMarksBlock(
  merged: ReadonlyMap<string, MergedReadingMarkBlock>,
): LiveReadingMarkBlock[] {
  const live: LiveReadingMarkBlock[] = []
  for (const [id, { mark }] of merged) {
    if (mark.del === 0) live.push({ id, mark })
  }
  return live.sort((a, b) =>
    (a.mark.pos ?? 0) - (b.mark.pos ?? 0) || a.mark.at - b.mark.at || a.id.localeCompare(b.id))
}

export const READING_MARK_STROKE_UNIT_BLOCK = 100

/** Points to the flat integer form a stroke is stored in. */
export function packReadingMarkStrokeBlock(
  points: readonly { x: number; y: number }[],
  unit: number = READING_MARK_STROKE_UNIT_BLOCK,
): number[] {
  const packed: number[] = []
  for (const point of points) packed.push(Math.round(point.x * unit), Math.round(point.y * unit))
  return packed
}

export function unpackReadingMarkStrokeBlock(
  packed: readonly number[],
  dims: number = 2,
  unit: number = READING_MARK_STROKE_UNIT_BLOCK,
): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = []
  for (let index = 0; index + 1 < packed.length; index += dims) {
    points.push({ x: packed[index] / unit, y: packed[index + 1] / unit })
  }
  return points
}
