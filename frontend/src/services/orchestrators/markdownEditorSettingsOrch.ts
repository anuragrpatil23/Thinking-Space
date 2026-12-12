import {
  readMarkdownEditorSettingsBlock,
  writeMarkdownEditorSettingsBlock,
  type MarkdownEditorSettingsBlock,
} from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'

export type { MarkdownEditorSettingsBlock }

export function readMarkdownEditorSettingsOrch(): MarkdownEditorSettingsBlock {
  return readMarkdownEditorSettingsBlock()
}

export function writeMarkdownEditorSettingsOrch(settings: MarkdownEditorSettingsBlock): void {
  writeMarkdownEditorSettingsBlock(settings)
}
