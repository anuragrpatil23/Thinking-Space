// Note composer domain — the pure half of New Note.
//
// Everything here is a plain function or constant: no React, no DOM beyond
// localStorage, no vault I/O. It was extracted out of `pages/NewThought.tsx`
// (2026-07-31) alongside `useNoteComposerOrch`, which owns the stateful half.
//
// The split exists so the composer has a real interface rather than being
// braided through JSX. That matters for two reasons: the architecture contract
// requires domain logic to live in blocks rather than orchestrators, and a
// headless composer is the precondition for ever rendering this surface with
// something other than React (a native iOS view, for instance).

import { joinEditsBlock } from '@/services/lego_blocks/units/joinEditsBlock'
import { editorLineEndingsBlock, restoreLineEndingsBlock } from '@/services/lego_blocks/units/lineEndingsBlock'

/** Ambient save state for the editing badge — mirrors the explorer's pattern,
 *  which is why New Note needs no Save button while auto-save is on. */
export type NoteSaveStateBlock = 'idle' | 'dirty' | 'saving' | 'saved' | 'failed'

/** What kind of note this is. Replaces the old "Make this a to do" switch
 *  (2026-07-31): the choice routes to a different capability and changes what
 *  save means, which is too much weight for a toggle sitting in a list of
 *  cosmetic ones.
 *
 *  Only `todo` changes the capability (`todos.create`); the rest go through
 *  `thoughts.create` and differ by tag. Note kind is deliberately *not*
 *  `frontmatter.type` — that field is the hierarchy's `NodeType`, a closed
 *  union with a level mapping (see ADR-004), and inventing a `meeting` level
 *  would destabilise the organizer. Tags are the universal field the note
 *  reader already queries. */
export type NoteKindBlock = 'thought' | 'meeting' | 'todo' | 'none'

export const NOTE_KIND_PREF_KEY_BLOCK = 'ltm-new-note-kind'

export const NOTE_KINDS_BLOCK: Array<{ id: NoteKindBlock; label: string }> = [
  { id: 'thought', label: 'Thought' },
  { id: 'meeting', label: 'Meeting' },
  { id: 'todo', label: 'To do' },
]

/** `none` left the picker 2026-10-29: an untagged note, indistinguishable on
 *  screen from Thought, so the choice meant nothing to anyone making it. The
 *  kind stays in the union for files that already carry it; a remembered
 *  `none` preference resumes as Thought. */
export function normalizePickableNoteKindBlock(kind: NoteKindBlock): NoteKindBlock {
  return kind === 'none' ? 'thought' : kind
}

export interface NoteContentMetaBlock {
  lines: number
  words: number
  headings: number
  size: string
}

/** The folder a note kind seeds the destination with, or `null` for "leave the
 *  folder where it is".
 *
 *  A seed, not a lock: the kind is a tag (or, for `todo`, a different
 *  capability), the folder is a place. Picking a kind moves the folder, and
 *  picking a folder afterwards overrides it and sticks.
 *
 *  `none` seeds nothing: it means "no kind tag", not "no folder". */
export function noteKindFolderBlock(kind: NoteKindBlock): string | null {
  if (kind === 'thought') return THOUGHTS_FOLDER_BLOCK
  if (kind === 'meeting') return 'meetings'
  if (kind === 'todo') return 'todos'
  return null
}

// ---------------------------------------------------------------------------
// Dates + filenames
// ---------------------------------------------------------------------------

export function todayFilenameBlock(): string {
  return `${todayDateStrBlock()}.md`
}

/** Where the thoughts written on a day go when nothing else was chosen. The day's first is that day's note: New Note
 *  opens on it, and Home on the iPhone shows its first line. */
export const THOUGHTS_FOLDER_BLOCK = 'thoughts'

export function todaysNotePathBlock(): string {
  return `${THOUGHTS_FOLDER_BLOCK}/${todayFilenameBlock()}`
}

export function todayDateStrBlock(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function filenameFromTitleBlock(title: string): string {
  const slug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug ? `${slug}.md` : todayFilenameBlock()
}

/** `2026-08-19.md` → `2026-08-19.md`, `2026-08-19-2.md`, `2026-08-19-3.md`…
 *
 *  The composer opens whatever is already at the target path — that is the
 *  feature, one note per day per folder — so "new note" has to *not* land on it.
 *  Suffixing the stem is the smallest thing that keeps the date (and therefore
 *  the sort order, and the frontmatter title) intact. */
export function numberedFilenameBlock(filename: string, attempt: number): string {
  const normalized = ensureMarkdownFilenameBlock(filename)
  if (attempt <= 1) return normalized
  return `${normalized.slice(0, -3)}-${attempt}.md`
}

/** Where the search for a free name gives up. Twenty notes in one folder on one
 *  day is not a naming problem any more, and an unbounded loop against the file
 *  system is not a thing to ship. */
export const NEW_NOTE_NAME_ATTEMPTS_BLOCK = 20

export function ensureMarkdownFilenameBlock(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return todayFilenameBlock()
  return /\.md$/i.test(trimmed) ? trimmed : `${trimmed}.md`
}

/** Join a destination folder and a leaf filename into a vault path, or `null`
 *  when either half is still missing. */
export function buildTargetPathBlock(destinationPath: string, leafFilename: string): string | null {
  if (!destinationPath.trim() || !leafFilename.trim()) return null
  return `${destinationPath.replace(/\/$/, '')}/${leafFilename}`
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

export function readJsonStorageBlock<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeJsonStorageBlock<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage failures in restricted runtimes.
  }
}

// ---------------------------------------------------------------------------
// Content derivation
// ---------------------------------------------------------------------------

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unitIndex]}`
}

export function computeNoteContentMetaBlock(content: string): NoteContentMetaBlock {
  const normalized = content.replace(/\r\n/g, '\n')
  const trimmed = normalized.trim()
  return {
    lines: trimmed ? normalized.split('\n').length : 0,
    words: trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0,
    headings: (normalized.match(/^#{1,6}\s/gm) || []).length,
    size: formatBytes(new TextEncoder().encode(normalized).length),
  }
}

/** Split a leading `---` YAML block off the body.
 *
 *  Deliberately local rather than importing `markdownFrontmatterBlock`: that
 *  module pulls `js-yaml` and lands in a different Rollup chunk, and importing
 *  it from here produced a chunk cycle that failed at runtime with
 *  "splitMarkdownFrontmatterBlock is not defined" (2026-07-31). The composer
 *  only needs the string split, not the parse. */
export function splitNoteFrontmatterBlock(content: string): { frontmatter: string; body: string } {
  const normalized = content.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  if (lines[0] !== '---') return { frontmatter: '', body: normalized }

  const closingIndex = lines.indexOf('---', 1)
  if (closingIndex < 0) return { frontmatter: '', body: normalized }

  return {
    frontmatter: `${lines.slice(0, closingIndex + 1).join('\n')}\n`,
    body: lines.slice(closingIndex + 1).join('\n').replace(/^\n/, ''),
  }
}

/** Non-empty trimmed lines — one todo item each. */
export function splitTodoItemsBlock(content: string): string[] {
  return content.split('\n').map(line => line.trim()).filter(Boolean)
}

/** The list on screen without the tasks that were sent: what was typed meanwhile stays. */
export function withoutSentTasksBlock(content: string, sent: string[]): string {
  const left = [...sent]
  const lines = content.split('\n').filter((line) => {
    const at = left.indexOf(line.trim())
    if (at === -1) return true
    left.splice(at, 1)
    return false
  })
  return lines.some(line => line.trim()) ? lines.join('\n') : ''
}

/** The title a note gets from its file's name. */
export function noteTitleFromFilenameBlock(filename: string): string {
  return filename
    .replace(/\.md$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim() || 'untitled'
}

/** Preview only — the real frontmatter is generated on save by the capability. */
export function buildFrontmatterPreviewBlock(options: {
  title: string
  emotions: string[]
  tags?: string[]
}): string {
  const lines = [
    `title: ${JSON.stringify(options.title)}`,
    'type: thought',
    'status: active',
  ]
  // Preview only shows what the user typed. The kind tag and the `emotion/*`
  // ones are appended on save by `createThought`, so listing them here would
  // claim more certainty than a preview has.
  const tags = options.tags ?? []
  if (tags.length > 0) {
    lines.push('tags:')
    for (const tag of tags) lines.push(`  - ${JSON.stringify(tag)}`)
  }
  if (options.emotions.length > 0) {
    lines.push('emotions:')
    for (const emotion of options.emotions) lines.push(`  - ${JSON.stringify(emotion)}`)
  }
  lines.push('created_at: <generated on save>')
  lines.push('updated_at: <generated on save>')
  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// Editor body <-> on-disk content
//
// The editor only ever sees prose. Two things are stripped on the way out and
// put back on the way in: the YAML frontmatter (generated on save — ten lines
// of uuid/key/tags appearing above the caret mid-sentence is unusable) and the
// canvas fence (nobody should stare at raw JSON).
//
// That makes this pair the one place in the composer where a pure-function bug
// can delete text with nothing on screen to show it: the editor hands back a
// body, and whatever this reassembles is what gets written. It lives here, and
// is round-trip tested, for exactly that reason.
// ---------------------------------------------------------------------------

/** Split frontmatter from body *losslessly*: `frontmatter + body === content`.
 *
 *  `splitNoteFrontmatterBlock` strips one leading newline off the body, which
 *  is right for display and wrong here — the composer reassembles on every
 *  keystroke, so that strip ate one blank line off the top of the note per
 *  save, cumulatively. Caught by the round-trip property test, 2026-08-22. */
export function splitNoteContentExactBlock(content: string): { frontmatter: string; body: string } {
  const lines = content.split('\n')
  // `---\r` counts: a CRLF note must still have its frontmatter hidden from the
  // editor. Splitting on '\n' and keeping the '\r' inside each line means the
  // join below reproduces the original bytes, so the split stays lossless
  // without normalising anything.
  const isFence = (line: string | undefined) => line === '---' || line === '---\r'
  if (!isFence(lines[0])) return { frontmatter: '', body: content }
  let closingIndex = -1
  for (let index = 1; index < lines.length; index += 1) {
    if (isFence(lines[index])) { closingIndex = index; break }
  }
  if (closingIndex < 0) return { frontmatter: '', body: content }
  const frontmatter = `${lines.slice(0, closingIndex + 1).join('\n')}\n`
  return { frontmatter, body: content.slice(frontmatter.length) }
}

/** The prose the editor should show for on-disk `content`. `isWhole`: the editor has the note from its
 *  first line, so properties at the top were typed there, and are not hidden from who types them. */
export function noteEditorBodyBlock(
  content: string,
  parseCanvas: (value: string) => { bodyWithoutCanvas: string },
  isWhole = false,
): string {
  const { frontmatter, body } = isWhole ? { frontmatter: '', body: content } : splitNoteContentExactBlock(content)
  const shown = parseCanvas(body).bodyWithoutCanvas
  return shown.slice(blankAfterFrontmatter(frontmatter, shown).length)
}

/** The blank line every writer here puts between the frontmatter and the text. It belongs to the
 *  frontmatter: shown, it pushed a new note's words down a line at its first save. */
function blankAfterFrontmatter(frontmatter: string, body: string): string {
  return frontmatter ? /^\r?\n/.exec(body)?.[0] ?? '' : ''
}

/** On-disk content for a `nextBody` the editor produced, preserving whatever
 *  frontmatter and canvas fence `content` already carried. */
export function applyEditorBodyBlock(
  content: string,
  nextBody: string,
  canvas: {
    parse: (value: string) => { fence: string | null; bodyWithoutCanvas: string }
    append: (body: string, fence: string) => string
  },
  isWhole = false,
): string {
  const { frontmatter, body } = isWhole ? { frontmatter: '', body: content } : splitNoteContentExactBlock(content)
  const parsed = canvas.parse(body)
  // An unchanged body must reproduce the file byte for byte. Canvas placement
  // is normalised (the fence moves to the end), so without this short-circuit
  // a note whose fence sits mid-document would be rewritten just by being
  // opened and touched — and the composer touches it on every keystroke.
  const blank = blankAfterFrontmatter(frontmatter, parsed.bodyWithoutCanvas)
  if (nextBody === parsed.bodyWithoutCanvas.slice(blank.length)) return content
  // A file without that line, and an empty line typed at the top: with one more, the typed one is still shown.
  const lead = blank || (frontmatter && /^\r?\n/.test(nextBody) ? '\n' : '')
  const nextWithCanvas = parsed.fence === null ? lead + nextBody : canvas.append(lead + nextBody, parsed.fence)
  return frontmatter + nextWithCanvas
}

/** `applyEditorBodyBlock` for a key typed while the editor may be behind the page. The editor takes
 *  over a changed text only once typing rests, so after the file has been read, or another writer's
 *  change was joined in, the next key still comes with the old text around it. `before` is what the
 *  editor showed before that key: when it is not the page's text, the key is replayed onto the page's. */
export function typeOntoContentBlock(
  content: string,
  nextBody: string,
  before: string | undefined,
  canvas: Parameters<typeof applyEditorBodyBlock>[2],
  isWhole = false,
): string {
  const body = noteEditorBodyBlock(content, canvas.parse, isWhole)
  const onPage = editorLineEndingsBlock(body)
  if (before === undefined || before === onPage) return applyEditorBodyBlock(content, nextBody, canvas, isWhole)
  const joined = rebaseBufferOntoWriteBlock({ submitted: before, onDisk: onPage, current: editorLineEndingsBlock(nextBody) })
  return applyEditorBodyBlock(content, restoreLineEndingsBlock(body, joined), canvas, isWhole)
}

// ---------------------------------------------------------------------------
// Durability decisions
//
// See docs/contracts/DURABILITY.md. These are the predicates that decide
// whether typed text may be discarded, and when a failed write is retried.
// They live here rather than inline in the orchestrator because they are the
// rules worth testing — the orchestrator around them is wiring.
// ---------------------------------------------------------------------------

/** Does the buffer hold text that is not on disk?
 *
 *  The single question every destructive path has to ask before it clears or
 *  replaces `content`. `base` is the last content known to be written — it is
 *  re-seeded after each successful save and each destination load, so equality
 *  means "already persisted" and anything else means "would be lost".
 *
 *  Whitespace-only content is not worth protecting; it is also what `canSave`
 *  refuses to write, so treating it as unsaved would deadlock every transition
 *  behind a save that can never succeed. */
export function bufferHasUnsavedTextBlock(content: string, base: string): boolean {
  if (!content.trim()) return false
  return content !== base
}

/** First retry delay after a failed save; doubles per consecutive failure. */
export const SAVE_RETRY_BASE_MS_BLOCK = 2000
/** Backoff ceiling. Long enough not to hammer an unavailable vault, short
 *  enough that a vault coming back is noticed within half a minute. */
export const SAVE_RETRY_MAX_MS_BLOCK = 30000

/** Backoff for the nth consecutive failed save. `0` means "no failure
 *  outstanding, do not schedule anything" and is the caller's cue to skip the
 *  timer entirely rather than schedule a zero-delay one. */
export function saveRetryDelayBlock(
  failureCount: number,
  baseMs = SAVE_RETRY_BASE_MS_BLOCK,
  maxMs = SAVE_RETRY_MAX_MS_BLOCK,
): number {
  if (!Number.isFinite(failureCount) || failureCount <= 0) return 0
  // 2 ** 1023 overflows to Infinity, and Math.min(Infinity, max) is still max,
  // so this is safe for any count — but clamp the exponent anyway so the
  // intermediate stays a real number and the behaviour is obvious to a reader.
  const exponent = Math.min(failureCount - 1, 32)
  return Math.min(baseMs * 2 ** exponent, maxMs)
}

/** What a completed move should do with the file it came from.
 *
 *  This is the one decision in the composer that deletes a file the user can
 *  see, so it is split out here to be tested directly rather than reasoned
 *  about inside an async callback.
 *
 *  `lastWritten` is what the composer last put at that path; `sessionStart` is
 *  what was there when this session first arrived. They differ because
 *  auto-save re-seeds the first one on every write — which is exactly why the
 *  second has to exist. Without it, a note you appended two lines to looks
 *  entirely yours, and the move would delete somebody's whole day. */
export type OriginCleanupActionBlock = 'delete' | 'restore' | 'leave' | 'changed-elsewhere'

export function originCleanupActionBlock(options: {
  /** Current content at the origin, or `null` if it is already gone. */
  onDisk: string | null
  lastWritten: string
  sessionStart: string
  /** Did this session bring the origin file into existence? */
  createdHere: boolean
}): OriginCleanupActionBlock {
  if (options.onDisk === null) return 'leave'
  // Something else wrote here since we last did. Not ours to touch, in either
  // direction — the same discipline `saveThoughtEdit` applies to conflicts.
  if (options.onDisk !== options.lastWritten) return 'changed-elsewhere'
  // We made it, so removing it takes nothing that predates us.
  if (options.createdHere) return 'delete'
  // It existed but held nothing: still safe to remove, and leaving it would be
  // the husk this contract exists to stop creating.
  if (!options.sessionStart.trim()) return 'delete'
  // It existed and had content. Put it back exactly as we found it — the note
  // moves, the additions go with it, the original day note stays whole.
  return 'restore'
}

/** Should an explicit save (Cmd+S / Ctrl+S) do anything?
 *
 *  Silence is the default answer. A reflex keystroke that raises a banner
 *  whenever there is nothing to write teaches people to stop pressing it, and
 *  the shortcut has to stay trustworthy in manual mode where it is the *only*
 *  way text reaches the note.
 *
 *  The todo branch is the sharp edge: `todos.create` appends, so re-submitting
 *  an unchanged list adds every task a second time. Auto-save avoids this by
 *  skipping todo mode entirely; an explicit save has to carry the guard
 *  itself, because a keystroke repeats far more readily than a button press. */
export function shouldRequestSaveBlock(options: {
  makeThisTodo: boolean
  content: string
  base: string
  saving: boolean
  loadingTargetContent: boolean
  canSave: boolean
  todoItemCount: number
}): boolean {
  if (options.saving || options.loadingTargetContent) return false
  if (options.makeThisTodo) {
    if (options.todoItemCount === 0) return false
  } else if (!bufferHasUnsavedTextBlock(options.content, options.base)) {
    return false
  }
  return options.canSave
}

/** Should the composer write on the way out (unmount, navigation, quit)?
 *
 *  Todo mode is excluded because `todos.create` *appends*: a flush there could
 *  duplicate every task, which is why auto-save skips it too. */
export function shouldFlushOnTeardownBlock(options: {
  makeThisTodo: boolean
  content: string
  base: string
}): boolean {
  if (options.makeThisTodo) return false
  return bufferHasUnsavedTextBlock(options.content, options.base)
}

// ---------------------------------------------------------------------------
// Draft reconciliation
// ---------------------------------------------------------------------------

/** What the user typed that isn't part of the loaded file yet. Switching
 *  destinations must not silently eat an unsaved draft. */
export function computeDraftRemainderBlock(current: string, base: string): string {
  if (!current) return ''
  if (!base) return current
  if (current.startsWith(base)) return current.slice(base.length)
  return current
}

/** Re-attach a preserved draft onto freshly loaded file content. */
export function mergeDraftBlock(base: string, draft: string): string {
  if (!draft) return base
  if (!base) return draft
  return base.endsWith('\n') || draft.startsWith('\n') ? base + draft : `${base}\n${draft}`
}

/** The one changed span between two strings: `from[start, end)` became `text`.
 *  Common prefix, then common suffix bounded so the two never overlap. */
function changedSpan(from: string, to: string): { start: number; end: number; text: string } {
  const max = Math.min(from.length, to.length)
  let prefix = 0
  while (prefix < max && from[prefix] === to[prefix]) prefix++
  let suffix = 0
  while (
    suffix < max - prefix
    && from[from.length - 1 - suffix] === to[to.length - 1 - suffix]
  ) suffix++
  return { start: prefix, end: from.length - suffix, text: to.slice(prefix, to.length - suffix) }
}

/** What the buffer should hold once a write of `submitted` lands as `onDisk`,
 *  given the buffer has meanwhile become `current`.
 *
 *  A save is async: write, fsync, rename, read back. The user keeps typing
 *  through all of it. Adopting `onDisk` wholesale (what the composer did) threw
 *  away every keystroke made in that window — and since an edit save always
 *  stamps `updated_at`, `onDisk` never equals `submitted`, so it happened on
 *  every save, not just slow ones. Same shape for a conflict: `submitted` is
 *  the last-known base, `onDisk` is what another writer left.
 *
 *  Both edits are replayed onto `submitted` when they touch disjoint spans
 *  (frontmatter/date header up top vs. typing in the body — the normal case).
 *  Otherwise line by line, and where both changed the same lines both stay
 *  (`joinEditsBlock`): one stretch from the first change to the last also spans
 *  what lies between two changes, and all of the other text was dropped. */
export function rebaseBufferOntoWriteBlock(options: {
  submitted: string
  onDisk: string
  current: string
}): string {
  const { submitted, onDisk, current } = options
  if (current === submitted) return onDisk
  if (onDisk === submitted || onDisk === current) return current
  // Only something put before it. Said outright: a comparison takes letters the two share for unchanged ones.
  if (onDisk.endsWith(submitted)) return onDisk.slice(0, onDisk.length - submitted.length) + current
  const disk = changedSpan(submitted, onDisk)
  const user = changedSpan(submitted, current)
  // Letter by letter only within whole lines: where one took out a line end beside the other's change, the two would run into one word.
  const between = submitted.slice(Math.min(disk.end, user.end), Math.max(disk.start, user.start))
  const removed = submitted.slice(disk.start, disk.end) + submitted.slice(user.start, user.end)
  if (removed.includes('\n') && !between.includes('\n')) return joinEditsBlock(submitted, onDisk, current)
  if (disk.end <= user.start) {
    return submitted.slice(0, disk.start) + disk.text
      + submitted.slice(disk.end, user.start) + user.text + submitted.slice(user.end)
  }
  if (user.end <= disk.start) {
    return submitted.slice(0, user.start) + user.text
      + submitted.slice(user.end, disk.start) + disk.text + submitted.slice(disk.end)
  }
  return joinEditsBlock(submitted, onDisk, current)
}
