import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import type { AppIconBlock } from '@/components/lego_blocks/units/ui/appIconsBlock'
import { isExcalidrawPathBlock } from '@/services/lego_blocks/units/excalidrawPathBlock'
import { isImageDocumentPathBlock } from '@/services/lego_blocks/units/imageDocumentPathBlock'

// How the Explorer marks a file, shared with the read-only tree.

export function explorerBaseFileIconBlock(name: string): AppIconBlock {
  const lower = name.toLowerCase()
  if (lower.endsWith('.md')) return APP_ICONS.note
  if (lower.endsWith('.url')) return APP_ICONS.link
  return APP_ICONS.file
}

/** One for each kind of file, where files of every kind stand in one list: search. */
export function fileKindIconBlock(path: string): AppIconBlock {
  const lower = path.toLowerCase()
  if (isExcalidrawPathBlock(lower)) return APP_ICONS.drawing
  if (isImageDocumentPathBlock(lower)) return APP_ICONS.picture
  if (lower.endsWith('.pdf')) return APP_ICONS.pdf
  if (lower.endsWith('.epub')) return APP_ICONS.book
  return explorerBaseFileIconBlock(path)
}

export function explorerFileIconColorBlock(name: string, isSelected: boolean): string {
  if (isSelected) return 'text-selected-accent-icon'
  const lower = name.toLowerCase()
  if (lower.endsWith('.url')) return 'text-tone-blue-vivid'
  if (isExcalidrawPathBlock(lower)) return 'text-tone-violet-vivid'
  if (lower.endsWith('.pdf')) return 'text-destructive-vivid'
  if (lower.endsWith('.epub')) return 'text-warning-vivid'
  return 'text-muted-foreground'
}
