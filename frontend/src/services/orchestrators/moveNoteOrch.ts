// Moves the note on New Note to another folder. See docs/contracts/DURABILITY.md.
//
// Ordered so that no failure can destroy: write the new file, read it back, and
// only then touch the one it came from. A failure before the last step leaves a
// duplicate, which a person fixes in seconds; the other order leaves nothing.

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { findFreeNoteFilenameBlock } from '@/services/lego_blocks/integrations/freeNoteFilenameBlock'
import type { CapabilityActor } from '@/services/lego_blocks/units/capabilityAreaBlock'
import {
  originCleanupActionBlock,
  splitNoteFrontmatterBlock,
  type NoteKindBlock,
} from '@/services/lego_blocks/units/noteComposerBlock'
import { invokeCapabilityOrThrow } from '@/services/orchestrators/capabilityRouterOrch'
import { syncSingleFile } from '@/services/orchestrators/vaultSyncOrch'
import { getThoughtForEdit } from '@/services/orchestrators/thoughtsOrch'

const ACTOR: CapabilityActor = { kind: 'human', id: 'ui.new-note' }

/** The file a note is moved away from, as the page knows it. */
export interface NoteOriginOrch {
  path: string | null
  /** What the page last wrote or read there. */
  lastWritten: string
  /** What was there when the page first came to it. */
  sessionStart: string
  /** Did the page bring the file into existence? */
  createdHere: boolean
}

/** Whether the first file will go. A note that stays there too keeps its id, so the new one gets its own. */
async function willOriginGo(origin: NoteOriginOrch): Promise<boolean> {
  if (!origin.path) return false
  const onDisk = await getVaultFS().read(origin.path).catch(() => null)
  return originCleanupActionBlock({ ...origin, onDisk }) === 'delete'
}

/** What is left to say of the origin, or '' when it is as it should be. */
async function cleanUpOrigin(origin: NoteOriginOrch): Promise<string> {
  if (!origin.path) return ''
  try {
    const fs = getVaultFS()
    if (!(await fs.exists(origin.path))) return ''
    const onDisk = await fs.read(origin.path)
    const action = originCleanupActionBlock({ ...origin, onDisk })
    if (action === 'delete') await fs.delete(origin.path)
    else if (action === 'restore') await fs.write(origin.path, origin.sessionStart, { expected: onDisk })
    else if (action === 'changed-elsewhere') return ' The original was changed elsewhere, so it was left in place.'
    return ''
  } catch {
    return ' The original could not be cleaned up and is still there.'
  }
}

/** Throws when nothing was moved. Never appends: a folder that already holds
 *  the name gets a `-2` beside it, so one move is always one file. */
export async function moveNoteOrch({ content, folder, filename, kind, emotions, tags, origin }: {
  content: string
  folder: string
  filename: string
  kind: Exclude<NoteKindBlock, 'todo'>
  emotions: string[]
  tags: string[]
  origin: NoteOriginOrch
}) {
  const chosen = await findFreeNoteFilenameBlock(folder, filename)
  if (!chosen) throw new Error(`Could not find a free file name in ${folder}.`)
  // The capability writes a frontmatter of its own; of the old one what a person put there travels, and all of it with the note itself.
  const { frontmatter, body } = splitNoteFrontmatterBlock(content)
  const { output_path: path } = await invokeCapabilityOrThrow({
    capability: 'thoughts.create',
    input: {
      folder_path: folder,
      filename: chosen,
      content: body,
      header_before: frontmatter,
      same_note: await willOriginGo(origin),
      title: null,
      date_header: false,
      emotions,
      tags,
      note_kind: kind,
    },
    actor: ACTOR,
  })
  const file = await getThoughtForEdit(path)
  const originNote = await cleanUpOrigin(origin)
  // While the first file was there the index took this one for its copy.
  await syncSingleFile(path)
  return { path, file, filename: chosen, originNote }
}
