// The app's pages as the shell loads them.
// The dashboard, the phone's first screen, is the only page in the entry (AppRoutesBlock).
import { lazy } from 'react'
import { preloadableComponentBlock } from '@/components/lego_blocks/units/PreloadableComponentBlock'
import { AiActivityPanelPreloadableBlock } from '@/components/lego_blocks/integrations/AiActivityPanelPreloadableBlock'
import { getUILayoutStateOrch } from '@/services/orchestrators/uiLayoutOrch'
import { homeIsCanvasBlock, readHomePageChoiceBlock } from '@/services/lego_blocks/integrations/homePageSettingBlock'

// Everyday pages the first screen never shows. Out of the startup bundle (see
// docs/contracts/STARTUP-PERFORMANCE.md), and fetched as soon as the app is
// idle after first paint, so opening one is still immediate.
export const ThinkingSpace = preloadableComponentBlock(() => import('@/pages/ThinkingSpace'))
export const NewThought = preloadableComponentBlock(() => import('@/pages/NewThought'))
export const Settings = preloadableComponentBlock(() => import('@/pages/Settings'))
export const Schedules = preloadableComponentBlock(() => import('@/pages/Schedules'))
// A new note first: it is the one thing that is always a touch away, and the one that must not wait.
const EVERYDAY = [NewThought, ThinkingSpace, Settings, Schedules]

// The board is the Mac's first screen and a tenth of the code; an iPhone never shows it.
export const HomeCanvas = preloadableComponentBlock(() => import('@/pages/HomeCanvas'))

/** What to fetch once the first screen stands. */
export const pagesToPreloadBlock = () => [...EVERYDAY, homeIsCanvasBlock(readHomePageChoiceBlock()) ? HomeCanvas : AiActivityPanelPreloadableBlock]

/** Before the app is drawn: what its first screen shows beyond the entry, so that it is there in the first frame.
 *  The board, or on an iPad's or a browser's dashboard the AI activity panel; an iPhone waits for nothing. */
export async function firstPageReadyBlock(): Promise<void> {
  const isAtHome = /^#?\/?(\?|$)/.test(window.location.hash)
  if (!isAtHome) return
  const more = homeIsCanvasBlock(readHomePageChoiceBlock()) ? HomeCanvas : getUILayoutStateOrch().mode === 'phone' ? null : AiActivityPanelPreloadableBlock
  await more?.preload().catch(() => undefined) // when it is drawn it tries again
}

// Heavy / rarely-used pages — lazy loaded (code-split into separate chunks)
export const ReadingPage = lazy(() => import('@/components/orchestrators/ReadingOrch'))
export const FeedPage = lazy(() => import('@/components/orchestrators/FeedOrch'))
export const VaultGraph = lazy(() => import('@/pages/VaultGraph'))
export const HomeSection = lazy(() => import('@/pages/HomeSection'))
