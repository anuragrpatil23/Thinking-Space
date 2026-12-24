import type { EditorView } from '@codemirror/view'

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'

/** Writes a file into `assets/` beside the note, never over one that is there, and gives what a link to it says. */
export async function storeBesideNoteBlock(file: File, notePath: string, name: string): Promise<string> {
  const noteDir = notePath.includes('/') ? notePath.slice(0, notePath.lastIndexOf('/') + 1) : ''
  const dot = name.lastIndexOf('.')
  const [stem, ending] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
  let target = `assets/${name}`
  for (let count = 2; await getVaultFS().exists(noteDir + target); count += 1) target = `assets/${stem} ${count}${ending}`
  await getVaultFS().writeBytes(noteDir + target, new Uint8Array(await file.arrayBuffer()))
  return target
}

/** Puts a pasted picture in `assets/` beside the note, and a link to it at the cursor. */
export async function pastePictureBlock(file: File, view: EditorView, notePath: string): Promise<void> {
  if (!notePath) return
  const mimeToExt: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/bmp': 'bmp',
    'image/avif': 'avif',
    'image/svg+xml': 'svg',
  }
  const ext = mimeToExt[file.type] ?? 'png'
  const wikilinkTarget = await storeBesideNoteBlock(file, notePath, `pasted-image-${Date.now()}.${ext}`)
  const { from, to } = view.state.selection.main
  const insert = `![[${wikilinkTarget}]]`
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: from + insert.length },
  })
  view.focus()
}
