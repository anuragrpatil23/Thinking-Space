import type { ComponentProps } from 'react'
import type AiActivityPanelBlock from '@/components/lego_blocks/integrations/AiActivityPanelBlock'
import { preloadableComponentBlock } from '@/components/lego_blocks/units/PreloadableComponentBlock'

/** The whole panel, apart from the first screen: an iPhone's Home has a tile of it and never the panel. Render it in a `<Suspense>`. */
export const AiActivityPanelPreloadableBlock = preloadableComponentBlock<NonNullable<ComponentProps<typeof AiActivityPanelBlock>>>(
  () => import('@/components/lego_blocks/integrations/AiActivityPanelBlock'),
)
