import { useMemo } from 'react'
import { buildFrontmatterPreviewBlock, computeNoteContentMetaBlock, noteTitleFromFilenameBlock } from '@/services/lego_blocks/units/noteComposerBlock'

/** What New Note says about the note: its words and lines, and the frontmatter it gets. */
export function useNoteFactsBlock({ editorBody, filename, emotions, tags }: { editorBody: string; filename: string; emotions: string[]; tags: string[] }) {
  // From what the person wrote, not from the file: its frontmatter has words and lines too.
  const contentMeta = useMemo(() => computeNoteContentMetaBlock(editorBody), [editorBody])
  const frontmatterPreview = useMemo(
    () => buildFrontmatterPreviewBlock({ title: noteTitleFromFilenameBlock(filename), emotions, tags }),
    [emotions, tags, filename],
  )
  return { contentMeta, frontmatterPreview }
}
