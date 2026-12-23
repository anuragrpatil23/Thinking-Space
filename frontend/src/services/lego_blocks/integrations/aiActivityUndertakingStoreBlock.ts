import yaml from 'js-yaml'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readOnceBlock, type ReadFolderBlock } from '@/services/lego_blocks/integrations/readOnceBlock'
import {
  parseUndertakingBlock,
  serializeUndertakingBlock,
  type TagVocabulary,
  type UndertakingRecord,
} from '@/services/lego_blocks/units/aiActivityUndertakingBlock'
import {
  parseSectionBlock,
  serializeSectionBlock,
  type SectionRecord,
} from '@/services/lego_blocks/units/aiActivitySectionBlock'

/**
 * Vault-side storage for undertaking records and the tag vocabulary.
 *
 * Layout — `ai-activity/thinking-organizer/<project>/`:
 *
 *   undertakings/*.md   one record each; the judgment half of an index entry
 *   sections/*.md       the six headings an undertaking files under
 *   tags.yaml           the project's tag vocabulary
 *   misattributed.md    chains this project shouldn't own (kept, not dropped)
 *
 * Under `ai-activity/` rather than beside the project, on authorship: the vault
 * is Anurag's and `ai-activity/` is Kai's. Revisitable after the first real
 * project — the move is cheap because ids are opaque, pointers are vault-root
 * relative, and there is a single writer.
 *
 * This directory is the one part of `ai-activity/` tracked in git, via the
 * `/ai-activity/*` + `!/ai-activity/thinking-organizer/` carve-out.
 */

const ROOT = 'ai-activity/thinking-organizer'

const lineFiles = readOnceBlock(parseUndertakingBlock)
const sectionFiles = readOnceBlock(parseSectionBlock)

export function undertakingDirBlock(projectId: string): string {
  return `${ROOT}/${projectId}/undertakings`
}

export function sectionDirBlock(projectId: string): string {
  return `${ROOT}/${projectId}/sections`
}

export function tagVocabularyPathBlock(projectId: string): string {
  return `${ROOT}/${projectId}/tags.yaml`
}

function fileNameFor(key: string): string {
  return `${key.replace(/[^A-Za-z0-9._-]+/g, '-')}.md`
}

export function undertakingPathBlock(projectId: string, key: string): string {
  return `${undertakingDirBlock(projectId)}/${fileNameFor(key)}`
}

export function sectionPathBlock(projectId: string, key: string): string {
  return `${sectionDirBlock(projectId)}/${fileNameFor(key)}`
}

async function readIfPresent(path: string): Promise<string | null> {
  const fs = getVaultFS()
  try {
    if (!(await fs.exists(path))) return null
    return await fs.read(path)
  } catch {
    return null
  }
}

/** Every record there is a file of, merged ones as well: for whoever needs the keys in use, or where one leads. */
export async function readUndertakingFilesBlock(projectId: string): Promise<ReadFolderBlock<UndertakingRecord>> {
  // A file that doesn't parse is skipped, not fatal. These are hand-editable
  // by design, so a half-finished edit must not take down the whole index.
  const { values: records, unread } = await lineFiles.folder(getVaultFS(), undertakingDirBlock(projectId), '.md')
  records.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt))
  return { values: records, unread }
}

/** Those that can be read; for who can do without the rest. */
export const listUndertakingFilesBlock = async (projectId: string): Promise<UndertakingRecord[]> =>
  (await readUndertakingFilesBlock(projectId)).values

/** Where a key leads now: itself, the line it was merged into, or null when there is none. */
export function lineResolverBlock(files: UndertakingRecord[]): (key: string) => string | null {
  const byKey = new Map(files.map(record => [record.key, record]))
  return (key) => {
    let record = byKey.get(key)
    // Merged on and on; never round in a circle.
    for (let step = 0; record?.mergedInto && step < 20; step += 1) record = byKey.get(record.mergedInto)
    return record && !record.mergedInto ? record.key : null
  }
}

/** A project's lines. One that was merged is not among them, and what grew out of it grew out of the line it is in now. */
export async function listUndertakingsBlock(projectId: string): Promise<UndertakingRecord[]> {
  const files = await listUndertakingFilesBlock(projectId)
  const living = files.filter(record => !record.mergedInto)
  if (living.length === files.length) return living
  const resolve = lineResolverBlock(files)
  return living.map(record => ({ ...record, grewOutOf: [...new Set(record.grewOutOf.map(key => resolve(key) ?? key))].filter(key => key !== record.key) }))
}

/** A section heading an undertaking files under (the `parent` of a record). */
export interface SectionEntry {
  key: string
  title: string
  sortOrder: number
}

/** The project's full section records, ordered as they should render. Empty
 *  when the project has no sections dir. */
export async function readSectionRecordsBlock(projectId: string): Promise<ReadFolderBlock<SectionRecord>> {
  const { values: out, unread } = await sectionFiles.folder(getVaultFS(), sectionDirBlock(projectId), '.md')
  out.sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title))
  return { values: out, unread }
}

export const listSectionRecordsBlock = async (projectId: string): Promise<SectionRecord[]> =>
  (await readSectionRecordsBlock(projectId)).values

/** The project's section headings — the lean {key,title,sortOrder} the index and
 *  the re-file dropdown read. Falls back to one group when there is no sections
 *  dir. */
export async function listSectionsBlock(projectId: string): Promise<SectionEntry[]> {
  const records = await listSectionRecordsBlock(projectId)
  return records.map(({ key, title, sortOrder }) => ({ key, title, sortOrder }))
}

export async function getSectionBlock(projectId: string, key: string): Promise<SectionRecord | null> {
  const direct = await readIfPresent(sectionPathBlock(projectId, key))
  if (direct) return parseSectionBlock(direct)
  const all = await listSectionRecordsBlock(projectId)
  return all.find(record => record.key === key) ?? null
}

export async function writeSectionBlock(projectId: string, record: SectionRecord): Promise<string> {
  const fs = getVaultFS()
  await fs.mkdir(sectionDirBlock(projectId))
  const path = sectionPathBlock(projectId, record.key)
  await fs.write(path, serializeSectionBlock(record))
  sectionFiles.forget(fs, path)
  return path
}

export async function deleteSectionBlock(projectId: string, key: string): Promise<void> {
  const fs = getVaultFS()
  const path = sectionPathBlock(projectId, key)
  await fs.delete(path)
  sectionFiles.forget(fs, path)
}

export async function getUndertakingBlock(
  projectId: string,
  key: string,
): Promise<UndertakingRecord | null> {
  const direct = await readIfPresent(undertakingPathBlock(projectId, key))
  const record = direct ? parseUndertakingBlock(direct) : null
  if (record && !record.mergedInto) return record
  // The filename is derived from the key, but a hand-renamed file should still
  // be findable by the key its frontmatter actually carries; and a merged line
  // is found where it went.
  const files = await listUndertakingFilesBlock(projectId)
  const living = lineResolverBlock(files)(key)
  return files.find(entry => entry.key === living) ?? null
}

/** Take a line's file away. Only for one that was added by itself and is not wanted: a merged one keeps its file. */
export async function deleteUndertakingBlock(projectId: string, key: string): Promise<void> {
  const path = await existingPathForKeyBlock(projectId, key)
  if (!path) return
  await getVaultFS().delete(path)
  lineFiles.forget(getVaultFS(), path)
}

/**
 * Find the file a key actually lives in, which is not always the file the key
 * would derive.
 *
 * `getUndertakingBlock` already knows this — it falls back to a scan when the
 * derived path misses — but the writer did not, and the asymmetry was a live
 * duplication bug: every record in this vault is named `undertaking-<slug>.md`
 * (the import's convention) while `undertakingPathBlock` derives
 * `<key>.md`, so the first head edit or assignment on any imported record would
 * have written a *second* file carrying the same key, and
 * `listUndertakingsBlock` would have returned the undertaking twice. Read and
 * write must resolve an address the same way, or the store forks.
 *
 * Returns null when the key is new, which is the only case that may mint a path.
 */
async function existingPathForKeyBlock(projectId: string, key: string): Promise<string | null> {
  const fs = getVaultFS()
  const derived = undertakingPathBlock(projectId, key)
  try {
    if (await fs.exists(derived)) return derived
  } catch {
    // Fall through to the scan; an exists() that throws is not an answer.
  }
  const dir = undertakingDirBlock(projectId)
  let names: string[] = []
  try {
    names = (await fs.list(dir)).files.filter(name => name.endsWith('.md'))
  } catch {
    return null
  }
  for (const name of names) {
    const content = await readIfPresent(`${dir}/${name}`)
    if (!content) continue
    if (parseUndertakingBlock(content)?.key === key) return `${dir}/${name}`
  }
  return null
}

export async function writeUndertakingBlock(
  projectId: string,
  record: UndertakingRecord,
): Promise<string> {
  const fs = getVaultFS()
  await fs.mkdir(undertakingDirBlock(projectId))
  const path =
    (await existingPathForKeyBlock(projectId, record.key)) ??
    undertakingPathBlock(projectId, record.key)
  await fs.write(path, serializeUndertakingBlock(record))
  lineFiles.forget(fs, path)
  return path
}

const DEFAULT_VOCABULARY: TagVocabulary = { tags: [] }

export async function readTagVocabularyBlock(projectId: string): Promise<TagVocabulary> {
  const content = await readIfPresent(tagVocabularyPathBlock(projectId))
  if (!content) return DEFAULT_VOCABULARY
  try {
    const parsed = yaml.load(content) as unknown
    if (Array.isArray(parsed)) {
      return { tags: parsed.filter((t): t is string => typeof t === 'string') }
    }
    if (parsed && typeof parsed === 'object') {
      const tags = (parsed as Record<string, unknown>).tags
      if (Array.isArray(tags)) {
        return { tags: tags.filter((t): t is string => typeof t === 'string') }
      }
    }
  } catch {
    // A broken vocabulary file must not block tagging — fall back to empty and
    // let `allowNew` carry the call.
  }
  return DEFAULT_VOCABULARY
}

export async function writeTagVocabularyBlock(
  projectId: string,
  vocabulary: TagVocabulary,
): Promise<string> {
  const fs = getVaultFS()
  await fs.mkdir(`${ROOT}/${projectId}`)
  const path = tagVocabularyPathBlock(projectId)
  const header =
    '# Tag vocabulary for this project.\n' +
    '# Anurag owns this list. Tagging refuses anything not named here unless\n' +
    '# explicitly forced, which is what stops near-duplicates accumulating.\n'
  await fs.write(path, header + yaml.dump({ tags: vocabulary.tags }, { lineWidth: -1 }))
  return path
}
