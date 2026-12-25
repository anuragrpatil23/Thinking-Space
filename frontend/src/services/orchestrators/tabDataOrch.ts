import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock, listIfThereBlock, readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { contentHashBlock } from '@/services/lego_blocks/units/contentHashBlock'
import { csvCellBlock } from '@/services/lego_blocks/units/csvLineBlock'
import { decodeDelimitedTableBlock } from '@/services/lego_blocks/units/csvTableCodecBlock'
import { decodeListCellBlock, encodeListCellBlock } from '@/services/lego_blocks/units/listCellBlock'
import { formatTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import {
  coerceTabFieldBlock,
  createTabRecordIdBlock,
  decodeTabRecordBlock,
  encodeTabRecordBlock,
  fieldNameProblemBlock,
  isTabNameBlock,
  isTabRecordIdBlock,
  isUnreadBlock,
  slugifyTabTitleBlock,
  type TabFieldNamesBlock,
  type TabFieldsBlock,
  type TabRecordBlock,
  type TabValuesBlock,
} from '@/services/lego_blocks/units/tabRecordCodecBlock'
import { writeCheckedBlock } from '@/services/lego_blocks/integrations/writeCheckedBlock'
import { keepWrittenFrontmatterBlock } from '@/services/lego_blocks/units/frontmatterKeepWrittenBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { announceTabWriteBlock, inTurnBlock, onTabWriteBlock, resetTabWriteTurnsBlock } from '@/services/lego_blocks/units/tabWritesBlock'

// Where a personal tab keeps what the person gives it: plain files in the
// vault. The shapes below are the ones F9 and si-research arrived at; which
// to pick, and why each exists, is in docs/personal-tabs/DATA.md.
//
//   records  one markdown note per item          <home>/<collection>/<id>.md
//   things   one FOLDER per item, for an item    <home>/<things>/<id>/<id>.md
//            that gathers several kinds of file  <home>/<things>/<id>/<log>.csv …
//   log      one CSV, a row per entry            <home>/<log>.csv
//   journal  one note of dated entries,          <home>/<journal>.md
//            only ever added to
//   settings one small JSON file                 personal-tabs/<tab>/settings.json
//
// <home> is `personal-tabs/<tab>` unless the tab names another folder: data
// belongs where the person keeps that part of their life, not where the app
// would file it.
//
// The rules every function here keeps (docs/contracts/DURABILITY.md):
//  - A change is made to the file as it is on disk NOW, not to what the page
//    last saw: each write re-reads, applies, writes. Two devices, an agent and
//    Obsidian can all edit the same vault.
//  - A file that cannot be read is reported, never overwritten and never dropped.
//  - Nothing is deleted outright. Removing moves the item to `_removed/`
//    (write the copy, read it back, only then delete), and can be undone.
//  - Writes to one file run one after another, never interleaved.

export const TAB_DATA_ROOT_ORCH = 'personal-tabs'
const REMOVED_FOLDER = '_removed'

export interface TabUnreadableFileBlock {
  /** Relative to the vault. */
  path: string
  reason: string
}

// ── shared plumbing ──

/** Told the tab id after any write made for a tab. */
export const onTabDataChangedOrch = onTabWriteBlock

function assertTabName(kind: string, value: string): void {
  if (!isTabNameBlock(value)) {
    throw new Error(`${kind} "${value}" must be lowercase letters, digits and dashes (for example "reading-list").`)
  }
}

function assertFieldNames(fields: TabFieldsBlock): void {
  for (const name of Object.keys(fields)) {
    const problem = fieldNameProblemBlock(name)
    if (problem) throw new Error(problem)
  }
}

/** A folder or file inside the vault: relative, forward slashes, no climbing out. */
function assertVaultPath(kind: string, path: string): string {
  const clean = path.trim().replace(/\/+$/, '')
  if (!clean || clean.startsWith('/') || clean.includes('\\') || clean.split('/').some(part => part === '' || part === '.' || part === '..' || part.startsWith('.'))) {
    throw new Error(`${kind} "${path}" must be a folder inside the vault, such as "projects/reading".`)
  }
  return clean
}

const madeFolders = new Set<string>()

async function ensureFolder(path: string): Promise<void> {
  if (madeFolders.has(path)) return
  const fs = getVaultFS()
  if (!(await fs.exists(path).catch(() => false))) await fs.mkdir(path)
  madeFolders.add(path)
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))
const unreadError = (what: string, error: unknown) => new Error(`The ${what} cannot be read, so nothing was changed (${reasonOf(error)}).`)

/**
 * Write a file again with a change made to it. `change` gets the text there now, null when there
 * is no file. It is asked again when something else wrote the file meanwhile (another profile's
 * window, an agent, Obsidian), so its answer must rest on that text alone.
 */
async function rewriteFile(what: string, path: string, change: (now: string | null) => string): Promise<void> {
  await inTurnBlock(path, async () => {
    await ensureFolder(path.split('/').slice(0, -1).join('/'))
    await untilWritten(path, async () => {
      const now = await readIfThereBlock(getVaultFS(), path).catch((error: unknown) => { throw unreadError(what, error) })
      await writeCheckedBlock(path, change(now), now)
    })
  })
}

/** Reads, changes and writes again while something else writes the file in between: a phone's words that came in that moment were gone (2026-12-25). */
async function untilWritten<T>(path: string, readAndWrite: () => Promise<T>): Promise<T> {
  for (let tries = 0; tries < 5; tries += 1) {
    try {
      return await readAndWrite()
    } catch (error) {
      // A new file that something else made first is refused in other words.
      if ((error as { code?: string } | null)?.code !== 'VAULT_FILE_CHANGED' && !(error instanceof Error && /already exists/i.test(error.message))) throw error
    }
  }
  throw new Error(`"${path}" is being changed by something else. Nothing was saved.`)
}

// ── records: one note per item ──

export interface TabCollectionBlock<F extends TabFieldsBlock> {
  tab: string
  name: string
  fields: F
  /** `personal-tabs/<tab>/<name>`, or the folder the tab named. */
  folder: string
  /** `file`: each item is `<id>.md`. `folder`: each item is a folder, `<id>/<id>.md`, and can own more files. */
  layout: 'file' | 'folder'
}

export type TabRecordPatchBlock<F extends TabFieldsBlock> = Partial<TabValuesBlock<F>> & { title?: string; body?: string }

export interface TabRecordsLoadBlock<F extends TabFieldsBlock> {
  records: TabRecordBlock<F>[]
  unreadable: TabUnreadableFileBlock[]
}

/** Describe a kind of item once, at the top of the tab; pass the result to every records function. */
export function defineTabCollectionOrch<F extends TabFieldsBlock>(def: {
  tab: string
  name: string
  fields: F & TabFieldNamesBlock<F>
  /** Keep the notes in this vault folder instead of `personal-tabs/<tab>/<name>`. */
  folder?: string
}): TabCollectionBlock<F> {
  assertTabName('Tab id', def.tab)
  assertTabName('Collection name', def.name)
  assertFieldNames(def.fields)
  return {
    tab: def.tab,
    name: def.name,
    fields: def.fields,
    folder: def.folder ? assertVaultPath('Folder', def.folder) : `${TAB_DATA_ROOT_ORCH}/${def.tab}/${def.name}`,
    layout: 'file',
  }
}

const recordPath = (collection: TabCollectionBlock<TabFieldsBlock>, id: string): string =>
  (collection.layout === 'folder' ? `${collection.folder}/${id}/${id}.md` : `${collection.folder}/${id}.md`)
const markerOf = (collection: TabCollectionBlock<TabFieldsBlock>): string => `${collection.tab}/${collection.name}`

interface CachedRecordFile {
  mtimeMs: number
  size: number
  record?: TabRecordBlock<TabFieldsBlock>
  reason?: string
}
const recordFileCache = new Map<string, CachedRecordFile>()

/** Every item in the collection, newest change first, and the files that could not be read. */
export async function loadTabRecordsOrch<F extends TabFieldsBlock>(collection: TabCollectionBlock<F>): Promise<TabRecordsLoadBlock<F>> {
  const fs = getVaultFS()
  // Throws when the folder is there and cannot be reached: an empty list would say that nothing was ever put in.
  const listed = await listIfThereBlock(fs, collection.folder)

  const records: TabRecordBlock<F>[] = []
  const unreadable: TabUnreadableFileBlock[] = []

  if (collection.layout === 'folder') {
    // Each thing is a folder holding its own note. A folder without that note is not a thing (yet): skipped, not an error.
    await Promise.all(listed.folders.filter(isTabRecordIdBlock).map(async (id) => {
      const path = recordPath(collection, id)
      try {
        const text = await readIfThereBlock(fs, path)
        if (text !== null) records.push(decodeTabRecordBlock(collection.fields, text, { path, id }).record)
      } catch (error) {
        unreadable.push({ path, reason: reasonOf(error) })
      }
    }))
    // One named by hand has its note all the same: said, or it would seem never to have been written.
    await Promise.all(listed.folders.filter(name => !isTabRecordIdBlock(name) && !name.startsWith('_') && !name.startsWith('.')).map(async (name) => {
      const path = `${collection.folder}/${name}/${name}.md`
      if (await fs.exists(path).catch(() => false)) unreadable.push({ path, reason: `Its folder and its note need a name of lowercase letters, digits and dashes, such as "${slugifyTabTitleBlock(name)}".` })
    }))
    records.sort((a, b) => a.title.localeCompare(b.title))
    unreadable.sort((a, b) => a.path.localeCompare(b.path))
    return { records, unreadable }
  }

  // With modification times, a file that has not changed is not read again.
  let stats: Array<{ name: string; mtimeMs: number; size: number }> | null = null
  if (fs.listFileStats) stats = await fs.listFileStats(collection.folder).catch(() => null)
  const names = stats ? stats.map(stat => stat.name) : listed.files
  const statByName = new Map((stats ?? []).map(stat => [stat.name, stat]))

  await Promise.all(names.filter(name => name.endsWith('.md')).map(async (name) => {
    const path = `${collection.folder}/${name}`
    const stat = statByName.get(name)
    const cached = recordFileCache.get(path)
    if (stat && cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
      if (cached.record) records.push(cached.record as TabRecordBlock<F>)
      else unreadable.push({ path, reason: cached.reason ?? 'unreadable' })
      return
    }
    let text: string
    try {
      text = await fs.read(path)
    } catch (error) {
      // Nothing about the file itself, so not remembered: the next look reads it again.
      unreadable.push({ path, reason: reasonOf(error) })
      return
    }
    try {
      const { record } = decodeTabRecordBlock(collection.fields, text, { path, id: name.slice(0, -3) })
      records.push(record)
      if (stat) recordFileCache.set(path, { mtimeMs: stat.mtimeMs, size: stat.size, record: record as TabRecordBlock<TabFieldsBlock> })
    } catch (error) {
      const reason = reasonOf(error)
      unreadable.push({ path, reason })
      if (stat) recordFileCache.set(path, { mtimeMs: stat.mtimeMs, size: stat.size, reason })
    }
  }))
  records.sort((a, b) => (b.updated || '').localeCompare(a.updated || '') || a.title.localeCompare(b.title))
  unreadable.sort((a, b) => a.path.localeCompare(b.path))
  return { records, unreadable }
}

/** Add an item. It needs a title; every field left out takes its fallback. */
export async function addTabRecordOrch<F extends TabFieldsBlock>(
  collection: TabCollectionBlock<F>,
  values: Partial<TabValuesBlock<F>> & { title: string; body?: string },
): Promise<TabRecordBlock<F>> {
  const title = values.title.trim()
  if (!title) throw new Error('An item needs a name.')
  const fs = getVaultFS()
  await ensureFolder(collection.folder)
  let id = createTabRecordIdBlock(title)
  while (await fs.exists(recordPath(collection, id)).catch(() => false)) id = createTabRecordIdBlock(title)
  const now = new Date().toISOString()
  const fieldValues: Record<string, unknown> = {}
  for (const [name, field] of Object.entries(collection.fields)) {
    fieldValues[name] = coerceTabFieldBlock(field, (values as Record<string, unknown>)[name])
  }
  const path = recordPath(collection, id)
  if (collection.layout === 'folder') await ensureFolder(`${collection.folder}/${id}`)
  const record = { ...fieldValues, id, title, body: values.body ?? '', path, created: now, updated: now, setAside: false, extra: {} } as TabRecordBlock<F>
  await inTurnBlock(path, () => writeCheckedBlock(path, encodeTabRecordBlock({ fields: collection.fields, marker: markerOf(collection), record }), null))
  recordFileCache.delete(path)
  announceTabWriteBlock(collection.tab)
  return record
}

/**
 * Change an item. `patch` is the fields to set, or a function of the item as it
 * is on disk right now. Fields the note carries that the tab does not know
 * are kept.
 */
export async function updateTabRecordOrch<F extends TabFieldsBlock>(
  collection: TabCollectionBlock<F>,
  id: string,
  patch: TabRecordPatchBlock<F> | ((current: TabRecordBlock<F>) => TabRecordPatchBlock<F>),
): Promise<TabRecordBlock<F>> {
  const path = recordPath(collection, id)
  const next = await inTurnBlock(path, () => untilWritten(path, async () => {
    const fs = getVaultFS()
    if (await isCertainlyMissingBlock(fs, path)) throw new Error('This item no longer exists. It may have been removed on another device.')
    let was: string
    let decoded
    try {
      was = await fs.read(path)
      decoded = decodeTabRecordBlock(collection.fields, was, { path, id })
    } catch (error) {
      throw new Error(`This item's file cannot be read, so nothing was changed (${reasonOf(error)}).`)
    }
    const change = typeof patch === 'function' ? patch(decoded.record) : patch
    const merged: Record<string, unknown> = { ...decoded.record }
    for (const [name, value] of Object.entries(change)) {
      if (value === undefined) continue
      if (name === 'title') {
        const title = String(value).trim()
        if (!title) throw new Error('An item needs a name.')
        merged.title = title
      } else if (name === 'body') {
        merged.body = String(value)
      } else if (collection.fields[name]) {
        merged[name] = value === null ? null : coerceTabFieldBlock(collection.fields[name], value)
      }
    }
    merged.updated = new Date().toISOString()
    if (!merged.created) merged.created = merged.updated
    const record = merged as TabRecordBlock<F>
    await writeCheckedBlock(path, keepWrittenFrontmatterBlock(was, encodeTabRecordBlock({
      fields: collection.fields,
      marker: markerOf(collection),
      record,
      previousFrontmatter: decoded.frontmatter,
      changed: Object.keys(change).filter(name => (change as Record<string, unknown>)[name] !== undefined),
    })), was)
    return record
  }))
  recordFileCache.delete(path)
  announceTabWriteBlock(collection.tab)
  return next
}

export interface TabRemovalBlock<T> {
  /** Put the item back exactly as it was. */
  restore: () => Promise<T>
}

/** `keepsBoth`: with a copy that could not be checked the original is only left where it is. Else that is an error. */
async function moveFile(from: string, to: string, keepsBoth = false): Promise<void> {
  const fs = getVaultFS()
  // One left there by a move that was cut off is written over
  const isChecked = await untilWritten(to, async () => {
    const text = await fs.read(from)
    const isRight = await writeCheckedBlock(to, text, await readIfThereBlock(fs, to))
    if (isRight && await fs.read(from) !== text) throw new VaultFileChangedError(from)
    return isRight
  })
  if (!isChecked) {
    if (keepsBoth) return
    throw new Error('Its copy could not be read back, so it was left where it is.')
  }
  await fs.delete(from)
}

/** Remove an item: it moves to the collection's `_removed/` folder and can be put back. */
export async function removeTabRecordOrch<F extends TabFieldsBlock>(
  collection: TabCollectionBlock<F>,
  id: string,
): Promise<TabRemovalBlock<TabRecordBlock<F>>> {
  if (collection.layout === 'folder') {
    throw new Error('A thing that owns a folder of files is set aside, not removed (setTabThingAsideOrch).')
  }
  const path = recordPath(collection, id)
  const removedFolder = `${collection.folder}/${REMOVED_FOLDER}`
  const removedPath = `${removedFolder}/${id}.md`
  await inTurnBlock(path, async () => {
    await ensureFolder(removedFolder)
    await moveFile(path, removedPath)
  })
  recordFileCache.delete(path)
  announceTabWriteBlock(collection.tab)
  return {
    restore: async () => {
      await inTurnBlock(path, () => moveFile(removedPath, path, true))
      recordFileCache.delete(path)
      announceTabWriteBlock(collection.tab)
      const fs = getVaultFS()
      return decodeTabRecordBlock(collection.fields, await fs.read(path), { path, id }).record
    },
  }
}

// ── log: one CSV, a row per entry ──

export interface TabLogBlock<F extends TabFieldsBlock> {
  tab: string
  name: string
  columns: F
  /** `personal-tabs/<tab>/<name>.csv`, or the file the tab named. */
  path: string
  /** The column that names a row. Adding a row whose key is already there replaces that row: one row a day. */
  key?: keyof F & string
}

export type TabLogRowBlock<F extends TabFieldsBlock> = TabValuesBlock<F> & { id: string }

export interface TabLogLoadBlock<F extends TabFieldsBlock> {
  rows: TabLogRowBlock<F>[]
  unreadable: TabUnreadableFileBlock[]
}

/** Describe a running log once (a weight a day, an expense a line); pass the result to every log function. */
export function defineTabLogOrch<F extends TabFieldsBlock>(def: {
  tab: string
  name: string
  columns: F & TabFieldNamesBlock<F>
  /**
   * The column that names a row, such as `day`. With it, adding a row for a
   * day that already has one replaces it, so there is never more than one row
   * a day. Without it, every add is a new row.
   */
  key?: keyof F & string
  /** Keep the file at this vault path (ending in `.csv`) instead of `personal-tabs/<tab>/<name>.csv`. */
  path?: string
}): TabLogBlock<F> {
  assertTabName('Tab id', def.tab)
  assertTabName('Log name', def.name)
  assertFieldNames(def.columns)
  if (def.key && !def.columns[def.key]) throw new Error(`The key "${def.key}" is not one of the log's columns.`)
  if (def.path && !def.path.endsWith('.csv')) throw new Error('A log is kept in a .csv file.')
  return {
    tab: def.tab,
    name: def.name,
    columns: def.columns,
    key: def.key,
    path: def.path ? assertVaultPath('File', def.path) : `${TAB_DATA_ROOT_ORCH}/${def.tab}/${def.name}.csv`,
  }
}

interface RawLog {
  header: string[]
  /** One map per row, keyed by column name; columns the tab does not know ride along. */
  rows: Array<Record<string, string>>
}

function parseLog(text: string): RawLog {
  const cells = decodeDelimitedTableBlock(text, ',').sheets[0].rows.map(row => row.map(cell => String(cell.value ?? '')))
  const header = (cells[0] ?? []).map(name => name.trim())
  if (!header.includes('id')) throw new Error('The file has no "id" column.')
  // Cells under no heading, or under a heading used twice, get one of their own: the next write keeps them.
  const width = cells.reduce((most, row) => row.reduce((last, value, index) => (value !== '' ? Math.max(last, index + 1) : last), most), header.length)
  for (let index = 0; index < width; index += 1) {
    if (!header[index] || header.indexOf(header[index]) < index) {
      let name = `column_${index + 1}`
      while (header.includes(name)) name += '_'
      header[index] = name
    }
  }
  const rows = cells.slice(1)
    .filter(row => row.some(value => value !== ''))
    .map(row => Object.fromEntries(header.map((name, index) => [name, row[index] ?? ''])))
  nameRows(rows)
  return { header, rows }
}

/**
 * A row written by hand has no id, and one copied in a spreadsheet has another's: a change would go to the first row
 * with it. Such a row is named by what it holds, so that it has the same id at every reading; the next write keeps it.
 */
function nameRows(rows: RawLog['rows']): void {
  const taken = new Set<string>()
  const unnamed = rows.filter((row) => {
    if (!row.id || taken.has(row.id)) return true
    taken.add(row.id)
    return false
  })
  for (const row of unnamed) {
    const base = `row-${contentHashBlock(JSON.stringify(row))}`
    let id = base
    for (let next = 2; taken.has(id); next += 1) id = `${base}-${next}`
    taken.add(id)
    row.id = id
  }
}

function stringifyLog(log: RawLog): string {
  return `${[log.header, ...log.rows.map(row => log.header.map(name => row[name] ?? ''))]
    .map(row => row.map(csvCellBlock).join(','))
    .join('\n')}\n`
}

function cellOf(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return encodeListCellBlock(value.map(String))
  return String(value)
}

function rowOf<F extends TabFieldsBlock>(log: TabLogBlock<F>, raw: Record<string, string>): TabLogRowBlock<F> {
  const out: Record<string, unknown> = { id: raw.id }
  for (const [name, field] of Object.entries(log.columns)) {
    const text = raw[name] ?? ''
    out[name] = coerceTabFieldBlock(field, field.kind === 'list' ? decodeListCellBlock(text) : text)
  }
  return out as TabLogRowBlock<F>
}

function logFrom<F extends TabFieldsBlock>(log: TabLogBlock<F>, text: string | null): RawLog {
  if (text === null) return { header: ['id', ...Object.keys(log.columns)], rows: [] }
  const raw = parseLog(text)
  // A column added to the tab later joins the file on its next write.
  for (const name of Object.keys(log.columns)) if (!raw.header.includes(name)) raw.header.push(name)
  return raw
}

/** Days and numbers no reader understands, as a spreadsheet leaves them ("12/1/26", "1,234.50"): a total is without them, so they are said. */
function unreadCellsOf<F extends TabFieldsBlock>(log: TabLogBlock<F>, rows: RawLog['rows']): string | null {
  const unread = Object.entries(log.columns)
    .filter(([, field]) => field.kind === 'date' || field.kind === 'number')
    .flatMap(([name, field]) => rows.filter(row => isUnreadBlock(field, row[name]?.trim())).map(row => ({ name, field, text: row[name] })))
  if (unread.length === 0) return null
  const [{ name, field, text }] = unread
  return `${name} "${text}" should be like ${field.kind === 'date' ? '2026-12-01' : '1234.5'}${unread.length > 1 ? ` (${unread.length} such values)` : ''}`
}

/** Every row, in the file's order (oldest first). The file is reported as unreadable when it is, or when days or numbers in it are. */
export async function loadTabLogOrch<F extends TabFieldsBlock>(log: TabLogBlock<F>): Promise<TabLogLoadBlock<F>> {
  try {
    const { rows } = logFrom(log, await readIfThereBlock(getVaultFS(), log.path))
    const unread = unreadCellsOf(log, rows)
    return { rows: rows.map(raw => rowOf(log, raw)), unreadable: unread ? [{ path: log.path, reason: unread }] : [] }
  } catch (error) {
    return { rows: [], unreadable: [{ path: log.path, reason: reasonOf(error) }] }
  }
}

/** Just the rows, for code that reads a log outside a hook (one figure from each of many logs). An unreadable log reads as no rows. */
export async function loadTabLogRowsOrch<F extends TabFieldsBlock>(log: TabLogBlock<F>): Promise<TabLogRowBlock<F>[]> {
  return (await loadTabLogOrch(log)).rows
}

async function changeLog<F extends TabFieldsBlock, T>(log: TabLogBlock<F>, change: (raw: RawLog) => T): Promise<T> {
  let result: T | undefined
  await rewriteFile('log\'s file', log.path, (now) => {
    let raw: RawLog
    try {
      raw = logFrom(log, now)
    } catch (error) {
      throw unreadError('log\'s file', error)
    }
    result = change(raw)
    return stringifyLog(raw)
  })
  announceTabWriteBlock(log.tab)
  return result as T
}

/** Add a row at the end. In a log with a `key`, a row with the same key is replaced in place instead. */
export async function appendTabLogRowOrch<F extends TabFieldsBlock>(log: TabLogBlock<F>, values: Partial<TabValuesBlock<F>>): Promise<TabLogRowBlock<F>> {
  return (await appendTabLogRowsOrch(log, [values]))[0]
}

/** The same for many rows at once, in one write (a week's forecast, a statement's lines). */
export async function appendTabLogRowsOrch<F extends TabFieldsBlock>(log: TabLogBlock<F>, rows: Array<Partial<TabValuesBlock<F>>>): Promise<TabLogRowBlock<F>[]> {
  if (rows.length === 0) return []
  return changeLog(log, raw => rows.map(values => addToLog(log, raw, values as Record<string, unknown>)))
}

function addToLog<F extends TabFieldsBlock>(log: TabLogBlock<F>, raw: RawLog, values: Record<string, unknown>): TabLogRowBlock<F> {
  if (log.key) {
    const keyCell = cellOf(coerceTabFieldBlock(log.columns[log.key], values[log.key]))
    const existing = keyCell ? raw.rows.find(row => row[log.key as string] === keyCell) : undefined
    if (existing) {
      for (const [name, field] of Object.entries(log.columns)) {
        const value = values[name]
        if (value !== undefined) existing[name] = cellOf(value === null ? null : coerceTabFieldBlock(field, value))
      }
      return rowOf(log, existing)
    }
  }
  const taken = new Set(raw.rows.map(row => row.id))
  let id = createTabRecordIdBlock('row')
  while (taken.has(id)) id = createTabRecordIdBlock('row')
  const row: Record<string, string> = { id }
  for (const [name, field] of Object.entries(log.columns)) row[name] = cellOf(coerceTabFieldBlock(field, values[name]))
  raw.rows.push(row)
  return rowOf(log, row)
}

/** In a log with a `key` no second row gets a key that is taken: every reader takes one row a day for granted. */
function assertKeyIsFree(column: string | undefined, raw: RawLog, row: Record<string, string>): void {
  const key = column && row[column]
  if (key && raw.rows.some(entry => entry.id !== row.id && entry[column] === key)) throw new Error(`There is an entry for ${formatTabDayBlock(key) || key} already.`)
}

/** Change one row, found by its id. */
export async function updateTabLogRowOrch<F extends TabFieldsBlock>(log: TabLogBlock<F>, id: string, patch: Partial<TabValuesBlock<F>>): Promise<TabLogRowBlock<F>> {
  return changeLog(log, (raw) => {
    const row = raw.rows.find(entry => entry.id === id)
    if (!row) throw new Error('That row no longer exists.')
    for (const [name, value] of Object.entries(patch)) {
      const field = log.columns[name]
      if (field && value !== undefined) row[name] = cellOf(value === null ? null : coerceTabFieldBlock(field, value))
    }
    if (log.key && patch[log.key] !== undefined) assertKeyIsFree(log.key, raw, row)
    return rowOf(log, row)
  })
}

/** Take one row out. `restore` puts it back where it was. */
export async function removeTabLogRowOrch<F extends TabFieldsBlock>(log: TabLogBlock<F>, id: string): Promise<TabRemovalBlock<TabLogRowBlock<F>>> {
  const taken = await changeLog(log, (raw) => {
    const index = raw.rows.findIndex(entry => entry.id === id)
    if (index < 0) throw new Error('That row no longer exists.')
    return { index, row: raw.rows.splice(index, 1)[0] }
  })
  return {
    restore: () => changeLog(log, (raw) => {
      assertKeyIsFree(log.key, raw, taken.row)
      if (!raw.rows.some(entry => entry.id === id)) raw.rows.splice(Math.min(taken.index, raw.rows.length), 0, taken.row)
      return rowOf(log, taken.row)
    }),
  }
}

// ── things: one folder per item ──
//
// For an item that gathers more than its own note: a plant with a watering
// log and a care journal, a company with prices, plans and readings. Each kind
// of fact gets its own file inside the thing's folder, named for what it
// holds, so two writers (the person, a sync, an agent) never share a file.
// A thing is never deleted, because its folder holds what was gathered about
// it: it is set aside.

/** Describe a kind of thing once; pass the result to the records functions and to the three `tabThing…` functions below. */
export function defineTabThingsOrch<F extends TabFieldsBlock>(def: { tab: string; name: string; fields: F & TabFieldNamesBlock<F>; folder?: string }): TabCollectionBlock<F> {
  return { ...defineTabCollectionOrch(def), layout: 'folder' }
}

/** The things in use, for code outside a screen (a sync's `things`). The ones set aside are left out. */
export async function loadTabThingsOrch<F extends TabFieldsBlock>(things: TabCollectionBlock<F>): Promise<TabRecordBlock<F>[]> {
  return (await loadTabRecordsOrch(things)).records.filter(record => !record.setAside)
}

/** A thing's own folder. */
export function tabThingFolderOrch(things: TabCollectionBlock<TabFieldsBlock>, thingId: string): string {
  if (things.layout !== 'folder') throw new Error('Only things (defineTabThingsOrch) have a folder each.')
  if (!isTabRecordIdBlock(thingId)) throw new Error(`"${thingId}" is not the id of a thing: pass the item's \`id\`.`)
  return `${things.folder}/${thingId}`
}

/** Set a thing aside, or bring it back. Its folder and everything in it stay exactly as they are. */
export async function setTabThingAsideOrch<F extends TabFieldsBlock>(things: TabCollectionBlock<F>, thingId: string, aside: boolean): Promise<TabRecordBlock<F>> {
  const path = recordPath(things, thingId)
  const next = await inTurnBlock(path, () => untilWritten(path, async () => {
    const fs = getVaultFS()
    let was: string
    let decoded
    try {
      was = await fs.read(path)
      decoded = decodeTabRecordBlock(things.fields, was, { path, id: thingId })
    } catch (error) {
      throw new Error(`This item's file cannot be read, so nothing was changed (${reasonOf(error)}).`)
    }
    const record = { ...decoded.record, setAside: aside, updated: new Date().toISOString() }
    const { set_aside: _dropped, ...kept } = decoded.frontmatter
    await writeCheckedBlock(path, keepWrittenFrontmatterBlock(was, encodeTabRecordBlock({ fields: things.fields, marker: markerOf(things), record, previousFrontmatter: kept })), was)
    return record
  }))
  announceTabWriteBlock(things.tab)
  return next
}

/** A set of notes that belongs to one thing: `<thing>/<name>/<id>.md`. */
export function tabThingCollectionOrch<F extends TabFieldsBlock>(things: TabCollectionBlock<TabFieldsBlock>, thingId: string, def: { name: string; fields: F & TabFieldNamesBlock<F> }): TabCollectionBlock<F> {
  return defineTabCollectionOrch<F>({ tab: things.tab, name: def.name, fields: def.fields, folder: `${tabThingFolderOrch(things, thingId)}/${def.name}` })
}

/** A log that belongs to one thing: `<thing>/<name>.csv`. */
export function tabThingLogOrch<F extends TabFieldsBlock>(things: TabCollectionBlock<TabFieldsBlock>, thingId: string, def: { name: string; columns: F & TabFieldNamesBlock<F>; key?: keyof F & string }): TabLogBlock<F> {
  return defineTabLogOrch<F>({ tab: things.tab, name: def.name, columns: def.columns, key: def.key, path: `${tabThingFolderOrch(things, thingId)}/${def.name}.csv` })
}

/** A journal that belongs to one thing: `<thing>/<name>.md`. */
export function tabThingJournalOrch(things: TabCollectionBlock<TabFieldsBlock>, thingId: string, name: string): TabJournalBlock {
  return defineTabJournalOrch({ tab: things.tab, name, path: `${tabThingFolderOrch(things, thingId)}/${name}.md` })
}

// ── journal: dated entries, only ever added to ──
//
// For what was thought at the time: a plan, a judgment, a comment. The entry
// from last month is the record of what was believed last month, so a change
// of mind is a new entry, never an edit. The file is an ordinary note:
//
//   ### 2026-12-10
//   Text of the entry.
//
// Anything above the first dated heading is kept and shown as one undated entry.

export interface TabJournalBlock {
  tab: string
  name: string
  /** `personal-tabs/<tab>/<name>.md`, or the file the tab named. */
  path: string
}

export interface TabJournalEntryBlock {
  /** Stable within the file: the day and the entry's place on that day. `undated` for text above the first heading. */
  id: string
  /** `YYYY-MM-DD`, or null for the undated text at the top. */
  day: string | null
  text: string
}

export function defineTabJournalOrch(def: { tab: string; name: string; path?: string }): TabJournalBlock {
  assertTabName('Tab id', def.tab)
  assertTabName('Journal name', def.name)
  if (def.path && !def.path.endsWith('.md')) throw new Error('A journal is kept in a .md file.')
  return { tab: def.tab, name: def.name, path: def.path ? assertVaultPath('File', def.path) : `${TAB_DATA_ROOT_ORCH}/${def.tab}/${def.name}.md` }
}

const JOURNAL_HEADING = /^### (\d{4}-\d{2}-\d{2})\s*$/

function parseJournal(text: string): TabJournalEntryBlock[] {
  const entries: TabJournalEntryBlock[] = []
  const perDay = new Map<string, number>()
  let day: string | null = null
  let lines: string[] = []
  const close = () => {
    const body = lines.join('\n').trim()
    if (day === null) {
      if (body) entries.push({ id: 'undated', day: null, text: body })
    } else {
      const place = (perDay.get(day) ?? 0) + 1
      perDay.set(day, place)
      entries.push({ id: `${day}#${place}`, day, text: body })
    }
    lines = []
  }
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const heading = JOURNAL_HEADING.exec(line)
    if (heading) {
      close()
      day = heading[1]
    } else {
      lines.push(line)
    }
  }
  close()
  return entries
}

/** Every entry, in the file's order (oldest first). A missing file is an empty journal. */
export async function loadTabJournalOrch(journal: TabJournalBlock): Promise<{ entries: TabJournalEntryBlock[]; unreadable: TabUnreadableFileBlock[] }> {
  const fs = getVaultFS()
  try {
    const text = await readIfThereBlock(fs, journal.path)
    return { entries: text === null ? [] : parseJournal(text), unreadable: [] }
  } catch (error) {
    return { entries: [], unreadable: [{ path: journal.path, reason: reasonOf(error) }] }
  }
}

/** Add an entry at the end. Nothing already in the file is touched. `day` is `YYYY-MM-DD`; today when left out. */
export async function appendTabJournalEntryOrch(journal: TabJournalBlock, entry: { text: string; day?: string }): Promise<void> {
  const text = entry.text.trim()
  if (!text) throw new Error('An entry needs some text.')
  const now = new Date()
  const day = entry.day ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('An entry\'s day is written YYYY-MM-DD.')
  await rewriteFile('journal\'s file', journal.path, (now) => {
    const before = now ?? ''
    const joiner = before === '' ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
    return `${before}${joiner}### ${day}\n${text}\n`
  })
  announceTabWriteBlock(journal.tab)
}

// ── settings: the tab's own choices ──

const settingsPath = (tab: string): string => `${TAB_DATA_ROOT_ORCH}/${tab}/settings.json`

function settingsFrom(text: string | null): Record<string, unknown> {
  if (text === null) return {}
  const parsed: unknown = JSON.parse(text)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('The settings file is not a list of names and values.')
  return parsed as Record<string, unknown>
}

/** The tab's saved choices over `defaults`. An unreadable file reads as the defaults and is reported. */
export async function loadTabSettingsOrch<S extends object>(tab: string, defaults: S): Promise<{ settings: S; unreadable: TabUnreadableFileBlock[] }> {
  assertTabName('Tab id', tab)
  try {
    return { settings: { ...defaults, ...settingsFrom(await readIfThereBlock(getVaultFS(), settingsPath(tab))) } as S, unreadable: [] }
  } catch (error) {
    return { settings: defaults, unreadable: [{ path: settingsPath(tab), reason: reasonOf(error) }] }
  }
}

/** The choices to save, or a function that works them out from all of them as they are now. */
export type TabSettingsPatchBlock<S extends object> = Partial<S> | ((now: S) => Partial<S>)

/** Save some of the tab's choices; the rest of the file is kept. A function gets what the file says, over `defaults`. */
export async function saveTabSettingsOrch<S extends object>(tab: string, patch: TabSettingsPatchBlock<S>, defaults?: S): Promise<void> {
  assertTabName('Tab id', tab)
  await rewriteFile('settings file', settingsPath(tab), (now) => {
    let current: Record<string, unknown>
    try {
      current = settingsFrom(now)
    } catch (error) {
      throw unreadError('settings file', error)
    }
    const change = typeof patch === 'function' ? patch({ ...defaults, ...current } as S) : patch
    return `${JSON.stringify({ ...current, ...change }, null, 2)}\n`
  })
  announceTabWriteBlock(tab)
}

/** Test seam: forget what this module remembers between calls. */
export function resetTabDataCachesOrch(): void {
  recordFileCache.clear()
  madeFolders.clear()
  resetTabWriteTurnsBlock()
}
