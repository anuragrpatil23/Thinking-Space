import type { ComponentProps } from 'react'
import type ChainTranscriptSlideOverBlock from '@/components/lego_blocks/integrations/ChainTranscriptSlideOverBlock'
import { lazyOnceOpenedBlock } from '@/components/lego_blocks/units/lazyOnceOpenedBlock'

/** The transcript over the page, for a page that loads at the start: with it comes all of markdown. */
const ChainTranscriptSlideOverLazyBlock = lazyOnceOpenedBlock<ComponentProps<typeof ChainTranscriptSlideOverBlock>>(
  () => import('@/components/lego_blocks/integrations/ChainTranscriptSlideOverBlock'),
  ({ chain }) => chain !== null,
)

export default ChainTranscriptSlideOverLazyBlock
