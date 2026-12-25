import { Suspense, memo, useCallback, useRef, type FocusEvent, type ReactNode } from 'react'
import { isMovingByKeyboardBlock } from '@/services/lego_blocks/units/keyboardNavBlock'
import MoonSceneFitBlock from '@/components/lego_blocks/units/MoonSceneFitBlock'
import SkyBackdropBlock from '@/components/lego_blocks/units/SkyBackdropBlock'
import HomeWelcomeBlock from '@/components/lego_blocks/integrations/HomeWelcomeBlock'
import { AiActivityPanelPreloadableBlock } from '@/components/lego_blocks/integrations/AiActivityPanelPreloadableBlock'
import { HOME_TILE_SHADOW_BLOCK } from '@/components/lego_blocks/units/HomeTileBlock'
import AiActivityHomeTileBlock from '@/components/lego_blocks/integrations/AiActivityHomeTileBlock'
import { feedAddressBlock } from '@/services/lego_blocks/units/feedAddressBlock'
import HomeTodayCardBlock from '@/components/lego_blocks/integrations/HomeTodayCardBlock'
import { scrollerOfBlock, useHomeStageBlock } from '@/components/lego_blocks/hooks/shared/useHomeStageBlock'
import { deriveAppSurfaceBlock } from '@/services/lego_blocks/units/appSurfaceBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import RssHomeTileBlock from '@/components/lego_blocks/units/RssHomeTileBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useNavigate } from 'react-router-dom'
import {
  HOME_SECTION_PAGES_BLOCK,
  type HomeSectionBlock,
} from '@/services/lego_blocks/units/homeSectionPagesBlock'
import {
  pushNativeNavigationBlock,
  setNativeNavigationStackBlock,
} from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'
import ThisWeekDigestBlock from '@/components/lego_blocks/integrations/ThisWeekDigestBlock'
import HomeBoardFeedBlock from '@/components/lego_blocks/integrations/HomeBoardFeedBlock'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { useDarkTopBlock } from '@/components/lego_blocks/hooks/shared/useDarkTopBlock'
import type { CanvasThemeTokens } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'

// memo: Home redraws on every address change (useNavigate), and each redraw of the panel animated
// every bar of its charts again (~870 bars, ~650 ms on each switch to or from Home).
const AiActivityPanelBlock = memo(AiActivityPanelPreloadableBlock)

/**
 * The flat (non-spatial) frame for Home — the iOS/web presentation of the same
 * content the spatial canvas anchor renders (`HomeAnchorTileBlock`). Instead of
 * FloatingPanels on a zoomable world, each panel is a plain card in a native
 * scroll column. Content decisions (which panels, in what order) stay shared
 * through the same lego blocks so the two homes can't drift.
 *
 * Frame split: Electron gets the spatial canvas; everything else gets this.
 */
function FlatPanel({
  theme,
  tile = false,
  children,
}: {
  theme: CanvasThemeTokens
  /** Holds a phone tile rather than a full card: a little less padding. */
  tile?: boolean
  children: ReactNode
}) {
  return (
    <div
      style={{
        borderRadius: tile ? 22 : 14,
        height: tile ? '100%' : undefined,
        padding: tile ? '22px 20px' : 20,
        background: theme.anchorPanelBg,
        border: `1px solid ${theme.anchorPanelBorder}`,
        boxShadow: tile ? HOME_TILE_SHADOW_BLOCK : theme.anchorPanelShadow,
      }}
    >
      {children}
    </div>
  )
}

/** Tab reaches the phone's tiles while they are still unseen under the welcome: the page goes to them. */
function bringTilesUp({ currentTarget }: FocusEvent<HTMLElement>) {
  const stage = currentTarget.closest<HTMLElement>('.ltm-home-stage')
  if (stage && isMovingByKeyboardBlock()) scrollerOfBlock(stage)?.scrollTo({ top: stage.offsetHeight })
}

export default function HomeFlatOrch() {
  const { resolvedColorMode } = useUIThemeBlock()

  // On Capacitor (iPhone) the backdrop follows time-of-day so the flat home
  // picks up the same day/night hues the canvas uses. On web/PWA we follow the
  // app color mode only (`followPhase: false`) so the backdrop always matches
  // the UI — that removes the old readability hazard where a night backdrop
  // sat under light-mode text, so no cream fallback is needed.
  const followPhase = isCapacitorNative()
  const theme = useCanvasThemeBlock({ followPhase })
  const navigate = useNavigate()
  const { layout } = useUILayoutBlock()
  const phone = layout.mode === 'phone'
  // Today's line is the iPhone's: an iPad's narrow window is laid out as a phone and stays as it was.
  const { iPhoneHandsetMode, iPadNarrowMode } = deriveAppSurfaceBlock(layout)
  const showsToday = iPhoneHandsetMode && !iPadNarrowMode
  const { stageRef, stageAreaRef, welcomeGroupRef, sceneRef, tilesRef, todayRef } = useHomeStageBlock(phone, showsToday)
  // On the iPhone shell a section's page is a native push: Swift slides it in
  // and shows a back arrow. The stack is set first so it is [home, page] when
  // the push lands — that count is what the back gesture and arrow check (same
  // ordering ThinkingSpaceOrch documents). Anywhere else, or if the bridge
  // rejects, it is a plain route change.
  // Stable, so the memoised AI activity tile is not drawn again when Home is.
  const openSectionRef = useRef<(section: HomeSectionBlock) => void>(() => {})
  const openAiActivity = useCallback(() => openSectionRef.current('ai-activity'), [])
  const openSection = (section: HomeSectionBlock) => {
    const { path } = HOME_SECTION_PAGES_BLOCK[section]
    if (!(layout.surface === 'capacitor-ios' && phone)) {
      navigate(path)
      return
    }
    void (async () => {
      try {
        await setNativeNavigationStackBlock(['/'])
        await pushNativeNavigationBlock(path)
      } catch (err) {
        console.warn(`[Home] native push to ${path} failed, falling back to navigate`, err)
        navigate(path)
      }
    })()
  }
  openSectionRef.current = openSection

  // When the resolved backdrop is dark but the app color mode is still light
  // (only on Capacitor, where the phase forces a night backdrop), scope a
  // `dark` class to the Home subtree so the panels' CSS-class text/muted colors
  // flip to readable dark values without touching the rest of the app.
  const scopeDark = theme.isDark && resolvedColorMode !== 'dark'

  // The night backdrop runs up under the clock.
  useDarkTopBlock(theme.isDark)

  return (
    <div className={`relative isolate ltm-page ltm-page-edge-bleed${scopeDark ? ' dark' : ''}`}>
      <SkyBackdropBlock theme={theme} />

      {phone ? (
        // Phone: one pinned stage, driven by the scroll. The page is two
        // screens tall and snaps between them, but nothing on it scrolls away:
        // the stage is sticky, and how far the page has scrolled (0 → 1) is
        // fed to it as `--p`. As it goes, the scene rides up a little at the
        // same size, the greeting shrinks to a caption under it, the mission
        // and quote fade, and the tiles rise in beneath. Everything moves by
        // transform and opacity only, tied to the finger — an earlier cut
        // flipped a timed animation at the half-way point and animated heights
        // and font size, which re-laid the page out every frame and stuttered.
        <div className="ltm-home-snap relative z-10 ltm-page-shell ltm-shell-medium">
          <div className="ltm-home-track relative h-[200svh]">
            {/* The two snap points. They carry no content. */}
            <div aria-hidden className="ltm-home-snap-screen pointer-events-none absolute inset-x-0 top-0 h-[100svh]" />
            <div aria-hidden className="ltm-home-snap-screen pointer-events-none absolute inset-x-0 top-[100svh] h-[100svh]" />

            <div
              ref={stageRef}
              className="ltm-home-stage sticky top-0 h-[100svh] pb-[calc(var(--ltm-safe-top,0px)+1.5rem)]"
            >
              <div ref={stageAreaRef} className="relative h-full">
                {/* Resting layout: scene and welcome, centred. */}
                <div className="ltm-home-rest flex h-full flex-col justify-center">
                  <div ref={welcomeGroupRef} className="mx-auto w-full max-w-3xl">
                    <div ref={sceneRef} className="ltm-home-scene">
                      <MoonSceneFitBlock />
                    </div>
                    <div className="mt-8">
                      <HomeWelcomeBlock theme={theme} showQuote airy stage />
                    </div>
                  </div>
                </div>

                {showsToday && (
                  <>
                    <div ref={todayRef} className="ltm-home-today ltm-home-fade absolute inset-x-0 z-[1]">
                      <HomeTodayCardBlock
                        theme={theme}
                        onRead={path => navigate(`/thinking-space?file=${encodeURIComponent(path)}`)}
                        onWrite={() => requestAppBlock('todays-note')}
                      />
                    </div>
                    {/* There is more below. Not a control, and nothing to read out. */}
                    <div aria-hidden className="ltm-home-dots ltm-home-fade pointer-events-none absolute flex flex-col gap-[7px] text-foreground">
                      <i className="h-1.5 w-1.5 rounded-full bg-current opacity-75" />
                      <i className="h-1.5 w-1.5 rounded-full bg-current opacity-[0.28]" />
                    </div>
                  </>
                )}

                {/* One wide tile and two half tiles, parked where they will
                    land (`--tiles-top`, measured). If the board is empty its
                    tile renders nothing, and the tile left alone on the second
                    row takes the full width instead of half of it. */}
                <div
                  ref={tilesRef}
                  onFocus={bringTilesUp}
                  className="ltm-home-tiles absolute inset-x-0 grid grid-cols-2 gap-4 [&>*:last-child:nth-child(even)]:col-span-2"
                >
                  <div className="col-span-2">
                    <FlatPanel theme={theme} tile>
                      <AiActivityHomeTileBlock onOpen={openAiActivity} />
                    </FlatPanel>
                  </div>
                  <FlatPanel theme={theme} tile>
                    <ThisWeekDigestBlock surface="tile" onOpen={() => openSection('worked-on')} />
                  </FlatPanel>
                  <HomeBoardFeedBlock surface="tile" onOpen={() => openSection('board')} />
                  {/* Not a Home section page: the reader lives in Thinking
                      Space's panel, so this switches tab and opens it there. */}
                  <RssHomeTileBlock theme={theme} onOpen={() => navigate(feedAddressBlock())} />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
      <div className="relative z-10 ltm-page-shell ltm-shell-medium pt-10 pb-6 sm:pt-16 sm:pb-10 md:pt-24 md:pb-16">
        <div className="mx-auto max-w-3xl">
          <MoonSceneFitBlock />
          <div className="mt-6">
            <HomeWelcomeBlock theme={theme} showQuote />
          </div>
        </div>

        <div className="mt-14 space-y-6 sm:mt-16">

          <FlatPanel theme={theme}>
            <Suspense fallback={null}><AiActivityPanelBlock enableManualSessions /></Suspense>
          </FlatPanel>

          <FlatPanel theme={theme}>
            <ThisWeekDigestBlock />
          </FlatPanel>

          <HomeBoardFeedBlock />
        </div>
      </div>
      )}
    </div>
  )
}
