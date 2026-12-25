import { STORAGE_KEYS, getJsonStorageItem, setJsonStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

export interface MarkdownEditorSettingsBlock {
  preserveSpacesInViewMode: boolean
  preserveNewlinesInViewMode: boolean
  /** Live preview: hide markdown syntax markers on non-cursor lines and style
   *  headings/emphasis/links in the editor. Off = the raw IA-writer feel. */
  livePreviewSyntaxHiding: boolean
  /** Document font for markdown (applies to reading view AND prose editing so
   *  the two surfaces always match). 'mono' recreates the typewriter feel. */
  documentFontFamily: 'sans' | 'serif' | 'mono'
  /** Document font size in px (12–24). */
  documentFontSizePx: number
  /** A note opened in the Explorer stands in the middle at `noteWidthPx`; off, it is as wide as the window. */
  noteInMiddle: boolean
  /** How wide its text is at most, in px. Tables and pictures may be wider (themes/note-width.css). */
  noteWidthPx: number
}

export const NOTE_WIDTH_BLOCK = { min: 480, max: 1200, step: 20, usual: 680 } as const

export const DOCUMENT_FONT_STACKS_BLOCK: Record<MarkdownEditorSettingsBlock['documentFontFamily'], string> = {
  sans: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Iowan Old Style", "Times New Roman", serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
}

function sanitizeDocumentFontFamilyBlock(value: unknown): MarkdownEditorSettingsBlock['documentFontFamily'] {
  return value === 'serif' || value === 'mono' ? value : 'sans'
}

function sanitizeDocumentFontSizeBlock(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 16
  return Math.min(24, Math.max(12, n))
}

function sanitizeNoteWidthBlock(value: unknown): number {
  const { min, max, usual } = NOTE_WIDTH_BLOCK
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : usual
}

function sanitizeMarkdownEditorSettingsBlock(
  value: Partial<MarkdownEditorSettingsBlock> | null | undefined,
): MarkdownEditorSettingsBlock {
  return {
    preserveSpacesInViewMode: value?.preserveSpacesInViewMode ?? true,
    preserveNewlinesInViewMode: value?.preserveNewlinesInViewMode ?? true,
    livePreviewSyntaxHiding: value?.livePreviewSyntaxHiding ?? true,
    documentFontFamily: sanitizeDocumentFontFamilyBlock(value?.documentFontFamily),
    documentFontSizePx: sanitizeDocumentFontSizeBlock(value?.documentFontSizePx),
    noteInMiddle: value?.noteInMiddle ?? true,
    noteWidthPx: sanitizeNoteWidthBlock(value?.noteWidthPx),
  }
}

export function readMarkdownEditorSettingsBlock(): MarkdownEditorSettingsBlock {
  const raw = getJsonStorageItem<Partial<MarkdownEditorSettingsBlock> | null>(
    STORAGE_KEYS.markdownEditorSettings,
    null,
  )
  return sanitizeMarkdownEditorSettingsBlock(raw)
}

const listeners = new Set<() => void>()

/** Tells when Settings, or an agent, changed one of these. Returns the unsubscribe. */
export function subscribeMarkdownEditorSettingsBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Something else wrote them, such as another window: whoever shows them reads them again. */
export function tellMarkdownEditorSettingsBlock(): void {
  listeners.forEach(tell => tell())
}

export function writeMarkdownEditorSettingsBlock(settings: MarkdownEditorSettingsBlock): void {
  setJsonStorageItem(
    STORAGE_KEYS.markdownEditorSettings,
    sanitizeMarkdownEditorSettingsBlock(settings),
  )
  tellMarkdownEditorSettingsBlock()
}
