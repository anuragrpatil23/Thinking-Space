import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import {
  createProjectUuidBlock,
  isValidProjectKeyBlock,
  normalizeProjectRootBlock,
  normalizeProjectsFileBlock,
  projectsFileToWriteBlock,
  relativizeProjectRootBlock,
  type ProjectBlock,
} from '@/services/lego_blocks/units/projectBlock'
import {
  normalizeProjectKindBlock,
  type ProjectKindBlock,
} from '@/services/lego_blocks/units/projectKindBlock'
import { renderProjectsMarkdownBlock, setCachedProjectKeysBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'

/**
 * projectsStorageBlock — read/write `.thinking-space/projects.json` and emit
 * an in-process change event so surfaces (canvas anchors, settings page) stay
 * in sync without a full app reload.
 *
 * Stored format: `{ version, projects: [ProjectBlock, ...] }`. The file is
 * created on first write; reads return an empty list when missing.
 *
 * `uuid` and `key` are addresses and are therefore write-once: `addProjectBlock`
 * mints them and `updateProjectBlock` accepts a `key` only for a project that
 * has none. Everything else is presentation and freely editable.
 */

export const PROJECTS_FILE_PATH_BLOCK = '.thinking-space/projects.json'
export const PROJECTS_MIRROR_PATH_BLOCK = '.thinking-space/projects.md'
export const PROJECTS_FILE_DIR_BLOCK = '.thinking-space'
export const PROJECTS_CHANGE_EVENT_BLOCK = 'thinking-space:projects-changed'

/** What to say when adding or updating gives null: silence would look like a save. */
export const PROJECTS_NOT_WRITTEN_BLOCK =
  'Could not read projects.json — it may have been written by a newer version on another device. ' +
  'Nothing was changed. Open the app on that device, or fix the file, then retry.'

export interface CreateProjectInputBlock {
  name: string
  /** Chosen once here; ignored later. Invalid or taken → left empty. */
  key?: string
  mission?: string
  description?: string
  roots?: string[]
  group?: string
  aliases?: string[]
  color?: string
  kind?: ProjectKindBlock
}

export interface UpdateProjectInputBlock {
  name?: string
  /** Only honoured while the project has no key — see the write-once note above. */
  key?: string
  mission?: string
  description?: string
  roots?: string[]
  group?: string
  aliases?: string[]
  color?: string
  kind?: ProjectKindBlock
}

function normalizeRootListBlock(value: string[] | undefined): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  // The adoption panel hands us the working directories the parser saw, which
  // are absolute by nature. Anything inside the vault is stored relative so it
  // survives the trip to a device that mounts the vault somewhere else.
  const vaultRoot = getStoredVaultRoot()
  for (const raw of value ?? []) {
    const root = relativizeProjectRootBlock(normalizeProjectRootBlock(raw), vaultRoot)
    if (!root || seen.has(root)) continue
    seen.add(root)
    out.push(root)
  }
  return out
}

function normalizeAliasListBlock(value: string[] | undefined): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of value ?? []) {
    const v = typeof raw === 'string' ? raw.trim() : ''
    if (!v || seen.has(v)) continue
    seen.add(v)
    out.push(v)
  }
  return out
}

/**
 * Read outcome, kept distinct from "no projects" on purpose.
 *
 * `unreadable` means the file exists but could not be parsed — most plausibly
 * written by a newer app version on another device via iCloud. Treating that as
 * an empty list would let the next mutation persist `[]` over real projects, so
 * mutators refuse to write instead.
 */
type ProjectsReadStateBlock =
  | { status: 'ok'; projects: ProjectBlock[] }
  | { status: 'missing' }
  | { status: 'unreadable'; reason?: string }

export async function readProjectsStateBlock(): Promise<ProjectsReadStateBlock> {
  try {
    const fs = getVaultFS()
    const raw = await readIfThereBlock(fs, PROJECTS_FILE_PATH_BLOCK)
    if (raw === null) return { status: 'missing' }
    const parsed = JSON.parse(raw) as unknown
    const file = normalizeProjectsFileBlock(parsed)
    if (!file) return { status: 'unreadable' }
    return { status: 'ok', projects: file.projects }
  } catch (error) {
    return { status: 'unreadable', reason: error instanceof Error ? error.message : undefined }
  }
}

function dispatchProjectsChangeBlock(): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent(PROJECTS_CHANGE_EVENT_BLOCK))
  } catch {
    /* no-op */
  }
}

/** The list as it was last read, for as long as the file cannot be. Only for showing: a change reads the file itself. */
const lastRead = new WeakMap<VaultFS, ProjectBlock[]>()

export async function readProjectsBlock(): Promise<ProjectBlock[]> {
  const fs = getVaultFS()
  const state = await readProjectsStateBlock()
  if (state.status === 'unreadable') return lastRead.get(fs) ?? []
  if (state.status === 'missing') { lastRead.delete(fs); return [] }
  lastRead.set(fs, state.projects)
  // Here, where every page's projects come from: a colour is the same whichever page read them first.
  setCachedProjectKeysBlock(state.projects.map(project => project.key).filter(Boolean))
  return state.projects
}

/** Changes the list as it is now, after every change before it. `change` answers null to leave it. False when the file cannot be read, so that nothing is written over. */
async function changeProjectsBlock(change: (projects: ProjectBlock[]) => ProjectBlock[] | null): Promise<boolean> {
  if ((await readProjectsStateBlock()).status === 'unreadable') return false
  let saved: ProjectBlock[] | null = null
  await changeFileBlock(PROJECTS_FILE_PATH_BLOCK, (text) => {
    const raw = text === null ? null : JSON.parse(text) as unknown
    const file = raw === null ? { projects: [] } : normalizeProjectsFileBlock(raw)
    if (!file) throw new Error(PROJECTS_NOT_WRITTEN_BLOCK)
    saved = change(file.projects)
    return saved && JSON.stringify(projectsFileToWriteBlock(raw, saved), null, 2)
  })
  if (saved) {
    await writeProjectsMirrorBlock(saved)
    dispatchProjectsChangeBlock()
  }
  return true
}

/**
 * Rewrite the human-readable `projects.md` mirror beside the JSON.
 *
 * A mirror, not a source: it exists so a person or an agent reading the vault
 * can see what the projects are without parsing JSON. Best-effort and always
 * after the JSON write — the registry must never fail to save because a
 * courtesy file could not be written.
 */
async function writeProjectsMirrorBlock(projects: ProjectBlock[]): Promise<void> {
  try {
    const fs = getVaultFS()
    const next = renderProjectsMarkdownBlock(projects)
    if (await fs.exists(PROJECTS_MIRROR_PATH_BLOCK)) {
      if ((await fs.read(PROJECTS_MIRROR_PATH_BLOCK)) === next) return
    }
    await fs.write(PROJECTS_MIRROR_PATH_BLOCK, next)
  } catch {
    /* no-op */
  }
}

/**
 * Bring the mirror and every open surface in line with `projects.json` as it
 * is on disk now. For edits made outside the app (an agent, a text editor,
 * another device) and for anything changed while the app was closed. Only the
 * mirror is written; the JSON is read, never rewritten. An unreadable or
 * missing file leaves the existing mirror alone.
 */
export async function reconcileProjectsFromDiskBlock(): Promise<void> {
  const state = await readProjectsStateBlock()
  if (state.status !== 'ok') return
  await writeProjectsMirrorBlock(state.projects)
  dispatchProjectsChangeBlock()
}

export async function addProjectBlock(input: CreateProjectInputBlock): Promise<ProjectBlock | null> {
  const uuid = createProjectUuidBlock()
  let added: ProjectBlock | null = null
  const isWritten = await changeProjectsBlock((projects) => {
    // A key is an address, so a duplicate is a collision, not a preference: two
    // projects sharing one would file their chains into the same directory.
    const taken = new Set(projects.map(p => p.key).filter(Boolean))
    const key = isValidProjectKeyBlock(input.key) && !taken.has(input.key) ? input.key : ''
    added = {
      uuid,
      key,
      name: input.name.trim() || 'Untitled project',
      mission: (input.mission ?? '').trim(),
      description: (input.description ?? '').trim(),
      roots: normalizeRootListBlock(input.roots),
      group: (input.group ?? '').trim(),
      aliases: normalizeAliasListBlock(input.aliases),
      // Organizer config: chosen later, in the project's own settings, never at
      // creation. Empty means the defaults (`epics`, "Tasks").
      color: (input.color ?? '').trim(),
      kind: normalizeProjectKindBlock(input.kind),
    }
    return [...projects, added]
  })
  return isWritten ? added : null
}

export async function updateProjectBlock(uuid: string, patch: UpdateProjectInputBlock): Promise<ProjectBlock | null> {
  let updated: ProjectBlock | null = null
  const isWritten = await changeProjectsBlock((projects) => {
    const taken = new Set(projects.filter(p => p.uuid !== uuid).map(p => p.key).filter(Boolean))
    updated = null
    const nextList = projects.map(project => {
      if (project.uuid !== uuid) return project
      // Write-once. A project that already has a key keeps it whatever the patch
      // says: hundreds of chains and organizer records are filed under it, and
      // renaming the address orphans every one of them.
      const key =
        project.key ||
        (isValidProjectKeyBlock(patch.key) && !taken.has(patch.key) ? patch.key : '')
      updated = {
        ...project,
        key,
        name: patch.name !== undefined ? patch.name.trim() || project.name : project.name,
        mission: patch.mission !== undefined ? patch.mission : project.mission,
        description: patch.description !== undefined ? patch.description : project.description,
        roots: patch.roots !== undefined ? normalizeRootListBlock(patch.roots) : project.roots,
        group: patch.group !== undefined ? patch.group.trim() : project.group,
        aliases: patch.aliases !== undefined ? normalizeAliasListBlock(patch.aliases) : project.aliases,
        color: patch.color !== undefined ? patch.color.trim() : project.color,
        kind: patch.kind !== undefined ? normalizeProjectKindBlock(patch.kind) : project.kind,
      }
      return updated
    })
    return updated && nextList
  })
  return isWritten ? updated : null
}

export async function removeProjectBlock(uuid: string): Promise<void> {
  await changeProjectsBlock((projects) => {
    const next = projects.filter(project => project.uuid !== uuid)
    return next.length === projects.length ? null : next
  })
}
