// Writes the note on New Note: into the file it came from, or a new one. A file
// that is there is written only when it is still the version that was read.

import { tellFileSavedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import type { CapabilityActor } from '@/services/lego_blocks/units/capabilityAreaBlock'
import type { NoteKindBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { invokeCapabilityOrThrow } from '@/services/orchestrators/capabilityRouterOrch'
import { getThoughtForEdit, saveThoughtEdit } from '@/services/orchestrators/thoughtsOrch'

const ACTOR: CapabilityActor = { kind: 'human', id: 'ui.new-note' }

/** Throws `ThoughtConflictError` when something else wrote the file, and "File already exists" when a new one's name is taken. */
export async function writeNoteOrch({ path, version, content, folder, filename, kind, emotions, tags }: {
  path: string
  /** What the file was when it was read; null when there is none yet. */
  version: { mtime: number; hash: string } | null
  content: string
  folder: string
  filename: string
  kind: Exclude<NoteKindBlock, 'todo'>
  emotions: string[]
  tags: string[]
}) {
  const { output_path: written } = version?.hash
    ? await saveThoughtEdit({ path, content, baseMtime: version.mtime, baseHash: version.hash })
    : await invokeCapabilityOrThrow({
      capability: 'thoughts.create',
      input: { folder_path: folder, filename, content, title: null, date_header: false, emotions, tags, note_kind: kind },
      actor: ACTOR,
    })
  // A save says so itself; another page may stand open where this note is new
  if (!version?.hash) tellFileSavedBlock(written)
  // Read back: the save writes frontmatter of its own, and the next conflict check needs this version.
  return { path: written, onDisk: await getThoughtForEdit(written) }
}
