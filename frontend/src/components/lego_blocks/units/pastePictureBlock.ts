import type { EditorView } from '@codemirror/view'

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'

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
  const noteDir = notePath.includes('/') ? notePath.slice(0, notePath.lastIndexOf('/')) : ''
  const filename = `pasted-image-${Date.now()}.${ext}`
  const storagePath = noteDir ? `${noteDir}/assets/${filename}` : `assets/${filename}`
  const wikilinkTarget = `assets/${filename}`
  const buffer = await file.arrayBuffer()
  await getVaultFS().writeBytes(storagePath, new Uint8Array(buffer))
  const { from, to } = view.state.selection.main
  const insert = `![[${wikilinkTarget}]]`
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: from + insert.length },
  })
  view.focus()
}
