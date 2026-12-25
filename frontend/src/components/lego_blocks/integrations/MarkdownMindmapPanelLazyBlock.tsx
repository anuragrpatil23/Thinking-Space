import type { ComponentProps } from 'react'
import type MarkdownMindmapPanelBlock from '@/components/lego_blocks/integrations/MarkdownMindmapPanelBlock'
import { lazyOnceOpenedBlock } from '@/components/lego_blocks/units/lazyOnceOpenedBlock'

/** The mindmap over a note, closed in every note and every editor. */
export default lazyOnceOpenedBlock<ComponentProps<typeof MarkdownMindmapPanelBlock>>(
  () => import('@/components/lego_blocks/integrations/MarkdownMindmapPanelBlock'),
  ({ open }) => open,
)
