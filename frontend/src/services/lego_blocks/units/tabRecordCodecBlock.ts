import {
  parseMarkdownFrontmatterBlock,
  stringifyMarkdownFrontmatterBlock,
} from '@/services/lego_blocks/units/markdownFrontmatterBlock'

// How a personal tab's record is written to the vault and read back.
//
// One record is one markdown note: its fields are YAML frontmatter, its notes
// are the body. A tab declares its fields once (`tabField.*`); this file turns
// a note into a typed record and back without losing anything it does not
// know about: a field added by hand, by Obsidian or by an agent is kept on
// every later save.
//
// Reading is forgiving, writing is exact. A field with the wrong kind of value
// reads as that field's fallback rather than failing the whole record; YAML
// that cannot be parsed at all throws, and the store reports that file as
// unreadable instead of overwriting it.

export type TabFieldKindBlock = 'text' | 'number' | 'boolean' | 'date' | 'list' | 'choice'

export interface TabFieldBlock<T> {
  kind: TabFieldKindBlock
  /** What the field reads as when the note has no usable value. */
  fallback: T
  choices?: readonly string[]
}

/** The field kinds a record can have. `date` is a day, written `YYYY-MM-DD`. */
export const tabField = {
  text: (fallback = ''): TabFieldBlock<string> => ({ kind: 'text', fallback }),
  number: (fallback: number | null = null): TabFieldBlock<number | null> => ({ kind: 'number', fallback }),
  boolean: (fallback = false): TabFieldBlock<boolean> => ({ kind: 'boolean', fallback }),
  date: (fallback: string | null = null): TabFieldBlock<string | null> => ({ kind: 'date', fallback }),
  list: (): TabFieldBlock<string[]> => ({ kind: 'list', fallback: [] }),
  choice: <C extends string>(choices: readonly C[], fallback: C = choices[0]): TabFieldBlock<C> => ({
    kind: 'choice',
    fallback,
    choices,
  }),
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a field map holds fields of every value type
export type TabFieldsBlock = Record<string, TabFieldBlock<any>>

export type TabValuesBlock<F extends TabFieldsBlock> = {
  [K in keyof F]: F[K] extends TabFieldBlock<infer T> ? T : never
}

/** What every record has besides its own fields. */
export interface TabRecordMetaBlock {
  /** Stable for the record's whole life; also its file name. */
  id: string
  title: string
  /** The note's text below the frontmatter (markdown). */
  body: string
  /** The record's file, relative to the vault. */
  path: string
  /** ISO time. */
  created: string
  updated: string
  /**
   * Set aside: kept, but out of the way. How a thing that owns a folder of
   * files is "removed" without deleting what was gathered about it.
   */
  setAside: boolean
  /**
   * Every frontmatter field the tab did not declare, as read. A page can show
   * these, so a field added to the note by hand or by an agent is visible
   * without a change to the tab.
   */
  extra: Record<string, unknown>
}

export type TabRecordBlock<F extends TabFieldsBlock> = TabValuesBlock<F> & TabRecordMetaBlock

/** Names a tab's own fields cannot use: the record's own, and the app's hierarchy keys. */
export const TAB_RESERVED_FIELD_NAMES_BLOCK = [
  'id', 'title', 'body', 'path', 'created', 'updated', 'tab_record', 'set_aside', 'extra', 'parent', 'type', 'level',
] as const

/**
 * Says a bad field name while the tab is written, where the mistake is: `fields: F & TabFieldNamesBlock<F>`.
 * `copyOf` would otherwise pass every check and stop the tab from opening (`fieldNameProblemBlock` is the
 * whole rule, when it runs). The sentence is the type, so that the compiler's message holds it.
 */
export type TabFieldNamesBlock<F> = {
  [K in keyof F]: string extends K ? unknown
    : K extends (typeof TAB_RESERVED_FIELD_NAMES_BLOCK)[number] ? 'Every item already has this name: pick another.'
      : K extends Lowercase<K & string> ? (K extends `${string}${'-' | ' ' | '.'}${string}` ? 'A field name is lowercase letters, digits and underscores: copy_of.' : unknown)
        : 'A field name is lowercase letters, digits and underscores: copy_of.'
}

/** Why a field cannot have this name, or null. */
export function fieldNameProblemBlock(name: string): string | null {
  if ((TAB_RESERVED_FIELD_NAMES_BLOCK as readonly string[]).includes(name)) return `"${name}" is a name every item already has; pick another field name.`
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(name)) return `Field "${name}" must be lowercase letters, digits and underscores (for example "copy_of").`
  return null
}

const OWN_FRONTMATTER_KEYS = ['title', 'tab_record', 'id', 'created', 'updated', 'set_aside']

const TAB_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/

/** A tab id, a collection name or a table name: lowercase words joined by dashes. */
export function isTabNameBlock(value: string): boolean {
  return TAB_ID_PATTERN.test(value)
}

/**
 * Whether a folder's name can be a thing's id. Of any length: what `createTabRecordIdBlock` makes is longer
 * than a tab's name may be, and an id that was once written must always be read (a limit here hid saved things).
 */
export function isTabRecordIdBlock(value: string): boolean {
  return /^[a-z0-9][a-z0-9-]*$/.test(value)
}

function isoDay(value: Date): string {
  // js-yaml reads an unquoted `2026-12-10` as midnight UTC.
  return value.toISOString().slice(0, 10)
}

function isEmptyTabValue(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)
}

/**
 * One raw frontmatter value as the field's type, or the field's fallback.
 * A number or day written as `null` in the file reads as empty, not as the
 * fallback: that is how a cleared field with a non-empty fallback stays cleared.
 */
export function coerceTabFieldBlock<T>(field: TabFieldBlock<T>, raw: unknown): T {
  const fallback = (): T => (Array.isArray(field.fallback) ? [...field.fallback] as unknown as T : field.fallback)
  switch (field.kind) {
    case 'text':
      if (typeof raw === 'string') return raw as unknown as T
      if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw) as unknown as T
      return fallback()
    case 'number': {
      if (raw === null) return null as unknown as T
      if (typeof raw === 'number' && Number.isFinite(raw)) return raw as unknown as T
      if (typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw))) return Number(raw) as unknown as T
      return fallback()
    }
    case 'boolean':
      if (typeof raw === 'boolean') return raw as unknown as T
      // Excel and Numbers write TRUE.
      if (typeof raw === 'string' && /^(true|yes)$/i.test(raw)) return true as unknown as T
      if (typeof raw === 'string' && /^(false|no)$/i.test(raw)) return false as unknown as T
      return fallback()
    case 'date':
      if (raw === null) return null as unknown as T
      if (raw instanceof Date && !Number.isNaN(raw.getTime())) return isoDay(raw) as unknown as T
      if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10) as unknown as T
      return fallback()
    case 'list':
      if (Array.isArray(raw)) return raw.filter(item => item !== null && item !== undefined).map(String) as unknown as T
      if (typeof raw === 'string' && raw.trim()) return raw.split(',').map(item => item.trim()).filter(Boolean) as unknown as T
      return fallback()
    case 'choice':
      if (typeof raw === 'string' && field.choices?.includes(raw)) return raw as unknown as T
      return fallback()
  }
}

const UNREAD = Symbol('unread')

/** Whether the note holds something here that the field cannot be read from: "about 400" in a number. */
export function isUnreadBlock(field: TabFieldBlock<unknown>, raw: unknown): boolean {
  return !isEmptyTabValue(raw) && coerceTabFieldBlock<unknown>({ ...field, fallback: UNREAD }, raw) === UNREAD
}

function isoTime(raw: unknown, fallback: string): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.toISOString()
  if (typeof raw === 'string' && !Number.isNaN(Date.parse(raw))) return raw
  return fallback
}

/** A file name's safe, readable start: "Dune (1965)!" → "dune-1965". */
export function slugifyTabTitleBlock(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
  return slug || 'item'
}

/** A new record's id: readable, and unique enough that two devices never pick the same one. */
export function createTabRecordIdBlock(title: string, random: () => number = Math.random): string {
  const suffix = Math.floor(random() * 36 ** 4).toString(36).padStart(4, '0')
  return `${slugifyTabTitleBlock(title)}-${suffix}`
}

export interface DecodedTabRecordBlock<F extends TabFieldsBlock> {
  record: TabRecordBlock<F>
  /** The note's frontmatter exactly as read, so a save can keep what it does not know. */
  frontmatter: Record<string, unknown>
}

/**
 * A note's text as a record. Throws when the frontmatter is not readable YAML;
 * never throws for a missing or mistyped field.
 */
export function decodeTabRecordBlock<F extends TabFieldsBlock>(
  fields: F,
  text: string,
  at: { path: string; id: string },
): DecodedTabRecordBlock<F> {
  const { frontmatter, body } = parseMarkdownFrontmatterBlock(text, { asWritten: true })
  const values: Record<string, unknown> = {}
  for (const [name, field] of Object.entries(fields)) values[name] = coerceTabFieldBlock(field, frontmatter[name])
  // YAML reads a title written by hand as `1984` or `2026-12-25` as a number or a day.
  const rawTitle = frontmatter.title instanceof Date ? isoDay(frontmatter.title) : typeof frontmatter.title === 'number' ? String(frontmatter.title) : frontmatter.title
  const title = typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle : at.id
  const record = {
    ...values,
    id: at.id,
    title,
    body,
    path: at.path,
    created: isoTime(frontmatter.created, ''),
    updated: isoTime(frontmatter.updated, ''),
    setAside: frontmatter.set_aside === true,
    extra: Object.fromEntries(Object.entries(frontmatter).filter(([key]) => !(key in fields) && !OWN_FRONTMATTER_KEYS.includes(key))),
  } as TabRecordBlock<F>
  return { record, frontmatter }
}

/**
 * A record as a note's text. Order is fixed so the file reads the same after
 * every save: title, the tab's fields as declared, anything else the note
 * already carried, then the record's own marks.
 */
export function encodeTabRecordBlock<F extends TabFieldsBlock>(input: {
  fields: F
  /** `<tab>/<collection>`: what marks the note as this collection's record. */
  marker: string
  record: TabRecordBlock<F>
  /** The frontmatter the note had when last read; unknown keys are kept. */
  previousFrontmatter?: Record<string, unknown>
  /** The fields this save sets. Any other keeps what the note says, also when the tab cannot read it. */
  changed?: readonly string[]
}): string {
  const { fields, marker, record, previousFrontmatter = {}, changed = [] } = input
  const own = new Set<string>([...Object.keys(fields), ...OWN_FRONTMATTER_KEYS])
  const frontmatter: Record<string, unknown> = { title: record.title }
  for (const name of Object.keys(fields)) {
    if (!changed.includes(name) && isUnreadBlock(fields[name], previousFrontmatter[name])) {
      frontmatter[name] = previousFrontmatter[name]
      continue
    }
    const value = (record as Record<string, unknown>)[name]
    // An empty value is left out of the file rather than written as `null`, `""` or `[]`:
    // the note then lists only what is known, and reads back as the field's fallback.
    // (A field whose fallback is NOT empty still writes its emptied value, or clearing it could never be saved.)
    if (value === undefined) continue
    if (isEmptyTabValue(value) && isEmptyTabValue(fields[name].fallback)) continue
    frontmatter[name] = value
  }
  for (const [key, value] of Object.entries(previousFrontmatter)) {
    if (!own.has(key)) frontmatter[key] = value
  }
  frontmatter.tab_record = marker
  // Written only when true, so an ordinary note carries no such line.
  if (record.setAside) frontmatter.set_aside = true
  frontmatter.id = record.id
  frontmatter.created = record.created
  frontmatter.updated = record.updated
  const text = stringifyMarkdownFrontmatterBlock({ frontmatter, body: record.body })
  return text.endsWith('\n') ? text : `${text}\n`
}
