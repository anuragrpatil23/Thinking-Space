import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { getNodeByKey } from '@/services/lego_blocks/integrations/dbBlock'
import { parseMarkdownFrontmatterBlock, splitMarkdownFrontmatterBlock } from '@/services/lego_blocks/units/markdownFrontmatterBlock'
import { editorLineEndingsBlock, restoreLineEndingsBlock } from '@/services/lego_blocks/units/lineEndingsBlock'
import { splitNoteContentExactBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { GENERATED_FRONTMATTER_KEYS_BLOCK, GENERATED_ONLY_TAGS_BLOCK } from '@/services/lego_blocks/units/noteHuskBlock'
import { rewriteNoteBlock } from '@/services/lego_blocks/units/noteRewriteBlock'
import { withPropertiesOfBlock } from '@/services/lego_blocks/units/propertyLinesBlock'
import { createNote, generateKey, parseNote, stringifyNote, type YAMLNote } from '@/services/lego_blocks/units/yamlNoteBlock'
import { syncSingleFile } from './vaultSyncOrch'
import {
  MarkdownDocumentConflictError,
  readMarkdownDocument,
  saveMarkdownDocument,
} from './markdownDocumentsOrch'

export async function getThoughtForEdit(path: string): Promise<{
  path: string
  content: string
  mtime: number
  hash: string
}> {
  return readMarkdownDocument(path, { anew: true })
}

export async function saveThoughtEdit(params: {
  path: string
  content: string
  baseMtime: number
  baseHash: string
}): Promise<{ output_path: string; revision_path: string | null }> {
  const result = await saveMarkdownDocument(params)
  return result
}

export { MarkdownDocumentConflictError as ThoughtConflictError }

/** Made for each file anew, or chosen on the page: nobody's own words. */
const GENERATED_PROPERTIES: ReadonlySet<string> = new Set([...GENERATED_FRONTMATTER_KEYS_BLOCK, 'emotions'])

export async function createThought(params: {
  folder_path: string
  filename: string
  content: string
  title: string | null
  date_header: boolean
  emotions: string[]
  /** Freeform tags. Emotions are *also* tags (`emotion/<slug>`) — this is the
   *  same field, just the part the user typed rather than the part a picker
   *  produced. */
  tags?: string[]
  /** Written as a tag, not as `frontmatter.type`: that field is the
   *  hierarchy's `NodeType` (closed union + level mapping, ADR-004), so a
   *  `meeting` value there would need a schema change. Defaults to 'thought'
   *  so every existing caller keeps its behaviour. */
  note_kind?: 'thought' | 'meeting' | 'none'
  /** Further frontmatter fields, written as given. For a link a thought
   *  carries to what it came from (a highlight, say). Never overrides a field
   *  this function sets. */
  extra_frontmatter?: Record<string, string>
  /** The header of the note this one takes the place of: what a person wrote there comes along as it is. */
  header_before?: string
  /** It is that very note at another place: its id, title and the day it was made stay too. */
  same_note?: boolean
}): Promise<{ output_path: string }> {
  const fs = getVaultFS()
  const outputPath = `${params.folder_path}/${params.filename}`

  const bodyParts: string[] = []
  const customTitle = params.title?.trim() || ''
  const emotions = (params.emotions || []).filter(e => e && e.trim())

  if (customTitle) {
    bodyParts.push(`# ${customTitle}`)
    bodyParts.push('')
  }

  if (params.date_header) {
    const today = new Date()
    const dayName = today.toLocaleDateString('en-US', { weekday: 'long' })
    const monthName = today.toLocaleDateString('en-US', { month: 'long' })
    bodyParts.push(`*${dayName}, ${monthName} ${today.getDate()}, ${today.getFullYear()}*`)
    bodyParts.push('')
  }

  bodyParts.push(params.content)

  const noteTitle = customTitle || deriveTitleFromFilename(params.filename)
  const kind = params.note_kind ?? 'thought'
  const kindTags = kind === 'none' ? [] : [kind]
  const freeformTags = (params.tags || []).map(tag => tag.trim()).filter(Boolean)
  // De-duped: a user can type `thought` by hand, and the kind already added it.
  const tags = [...new Set([...kindTags, ...freeformTags, ...emotions.map(emotionToTag)])]
  const note = createNote({
    type: 'thought',
    title: noteTitle,
    tags,
    body: bodyParts.join('\n'),
  })
  note.frontmatter.key = await ensureUniqueKeyForPath(outputPath, note.frontmatter.key)
  if (emotions.length > 0) {
    note.frontmatter.emotions = emotions
  }
  for (const [field, value] of Object.entries(params.extra_frontmatter ?? {})) {
    const frontmatter = note.frontmatter as unknown as Record<string, unknown>
    if (!(field in frontmatter)) frontmatter[field] = value
  }

  await fs.mkdir(params.folder_path)
  const whole = bodyParts.length === 1 ? withOwnHeaderBlock(params.content, note, [...freeformTags, ...emotions.map(emotionToTag)]) : null
  const text = whole ?? stringifyNote(note)
  const before = params.header_before
  await fs.create(outputPath, !before ? text
    : params.same_note ? sameNoteBlock(before, text, note)
      : withPropertiesOfBlock(text, before, GENERATED_PROPERTIES))
  await syncSingleFile(outputPath, fs)
  return { output_path: outputPath }
}

/** `text` under the header the note had, with the tags chosen since. */
function sameNoteBlock(header: string, text: string, made: YAMLNote): string {
  const { frontmatter, body } = splitNoteContentExactBlock(text)
  const moved = withPropertiesOfBlock(`${header}${body}`, frontmatter, new Set())
  const note = parseNote(moved)
  if (!note) return withPropertiesOfBlock(text, header, GENERATED_PROPERTIES)
  const chosen = made.frontmatter.tags ?? []
  const own = (note.frontmatter.tags ?? []).filter(tag => !GENERATED_ONLY_TAGS_BLOCK.has(tag))
  const tags = [...new Set([...chosen, ...own])]
  if (tags.length > 0 || note.frontmatter.tags) note.frontmatter.tags = tags
  return rewriteNoteBlock(moved, note)
}

/** A text that has a header already (a whole note, restored from a draft) keeps it letter by letter, with the
 *  generated fields it lacks below its own: never a second header above it. Null when it has none that can be
 *  read, or when tags were chosen that it does not have. */
function withOwnHeaderBlock(content: string, made: YAMLNote, chosenTags: string[]): string | null {
  const text = editorLineEndingsBlock(content)
  const { frontmatter, body } = splitNoteContentExactBlock(text)
  const own = parseNoteHeaderBlock(content)
  if (!frontmatter || !own) return null
  const ownTags = Array.isArray(own.tags) ? own.tags : []
  if (chosenTags.some(tag => !ownTags.includes(tag))) return null
  const lacking = Object.fromEntries(Object.entries(made.frontmatter).filter(([field]) => !(field in own)))
  if (Object.keys(lacking).length === 0) return content
  const { frontmatterBlock: added } = splitMarkdownFrontmatterBlock(stringifyNote({ ...made, frontmatter: lacking as unknown as YAMLNote['frontmatter'], body: '' }))
  const lines = added.split('\n').slice(1, -2)
  return restoreLineEndingsBlock(content, `${frontmatter.slice(0, -'---\n'.length)}${lines.join('\n')}\n---\n${body}`)
}

function parseNoteHeaderBlock(content: string): Record<string, unknown> | null {
  try {
    const { frontmatter } = parseMarkdownFrontmatterBlock(content)
    return Object.keys(frontmatter).length > 0 ? frontmatter : null
  } catch {
    return null
  }
}

function deriveTitleFromFilename(filename: string): string {
  const basename = filename.replace(/\.md$/i, '')
  const normalized = basename.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  return normalized || 'Untitled Note'
}

function emotionToTag(emotion: string): string {
  const slug = generateKey(emotion.trim())
  return slug ? `emotion/${slug}` : 'emotion/unknown'
}

async function ensureUniqueKeyForPath(filePath: string, suggested: string): Promise<string> {
  const fallback = generateKey(filePath) || 'thought'
  const base = suggested || fallback
  let candidate = base
  let suffix = 2

  while (suffix < 1000) {
    const existing = await getNodeByKey(candidate)
    if (!existing || existing.filePath === filePath) return candidate
    candidate = `${base}-${suffix}`
    suffix += 1
  }

  throw new Error(`Could not generate a unique key for ${filePath}`)
}
