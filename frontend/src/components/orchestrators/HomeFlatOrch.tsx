import { Suspense, memo, useCallback, useEffect, useRef, type FocusEvent, type ReactNode } from 'react'
import { isMovingByKeyboardBlock } from '@/services/lego_blocks/units/keyboardNavBlock'
import MoonSceneFitBlock from '@/components/lego_blocks/units/MoonSceneFitBlock'
import SkyBackdropBlock from '@/components/lego_blocks/units/SkyBackdropBlock'
import HomeWelcomeBlock from '@/components/lego_blocks/integrations/HomeWelcomeBlock'
import { AiActivityPanelPreloadableBlock } from '@/components/lego_blocks/integrations/AiActivityPanelPreloadableBlock'
import { HOME_TILE_SHADOW_BLOCK } from '@/components/lego_blocks/units/HomeTileBlock'
import AiActivityHomeTileBlock from '@/components/lego_blocks/integrations/AiActivityHomeTileBlock'
import { feedAddressBlock } from '@/services/lego_blocks/units/feedAddressBlock'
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

function scrollerOf(stage: HTMLElement): HTMLElement | null {
  let at = stage.parentElement
  while (at && !/^(auto|scroll)$/.test(getComputedStyle(at).overflowY)) at = at.parentElement
  return at
}

/** Tab reaches the phone's tiles while they are still unseen under the welcome: the page goes to them. */
function bringTilesUp({ currentTarget }: FocusEvent<HTMLElement>) {
  const stage = currentTarget.closest<HTMLElement>('.ltm-home-stage')
  if (stage && isMovingByKeyboardBlock()) scrollerOf(stage)?.scrollTo({ top: stage.offsetHeight })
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
  // The phone stage. Two jobs, both off the render path:
  //  - measure where things rest and where they should land, and hand those
  //    distances to CSS as variables;
  //  - feed scroll progress to CSS as `--p`, at most once a frame.
  // No React state is involved: nothing here may re-render Home mid-motion.
  const stageRef = useRef<HTMLDivElement | null>(null)
  const stageAreaRef = useRef<HTMLDivElement | null>(null)
  const welcomeGroupRef = useRef<HTMLDivElement | null>(null)
  const sceneRef = useRef<HTMLDivElement | null>(null)
  const tilesRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!phone) return
    const stage = stageRef.current
    const area = stageAreaRef.current
    const group = welcomeGroupRef.current
    const scene = sceneRef.current
    const tiles = tilesRef.current
    if (!stage || !area || !group || !scene || !tiles) return

    // Landed layout, top to bottom: scene, small greeting, tiles.
    // Generous gaps: the screen is tall, and at 14/18px the scene, greeting
    // and tiles read as one clump crammed into the middle of it.
    const GAP_SCENE_TITLE = 30
    const SMALL_TITLE_H = 24
    const GAP_TITLE_TILES = 36
    const TILES_DROP = 26
    const measure = () => {
      const title = group.querySelector('h1')
      if (!title) return
      const areaH = area.clientHeight
      const sceneH = scene.offsetHeight
      // offsetTop is layout position, untouched by the transforms in play.
      const restTop = group.offsetTop
      const landedH = sceneH + GAP_SCENE_TITLE + SMALL_TITLE_H + GAP_TITLE_TILES + tiles.offsetHeight
      // Above centre, not on it: of the height left over, about a third goes
      // above the group and the rest below, so the scene sits high and the
      // tiles keep clear air between them and the dock.
      const landedTop = Math.max(16, (areaH - landedH) * 0.34)
      stage.style.setProperty('--d-scene', `${landedTop - restTop}px`)
      stage.style.setProperty(
        '--d-title',
        `${landedTop + sceneH + GAP_SCENE_TITLE - (title as HTMLElement).offsetTop}px`,
      )
      // The tiles sit a further step below the greeting than the group's
      // own rhythm puts them. Added here, not to the gap above, so it lowers
      // the tiles without the centring pulling the scene up to compensate.
      stage.style.setProperty(
        '--tiles-top',
        `${landedTop + sceneH + GAP_SCENE_TITLE + SMALL_TITLE_H + GAP_TITLE_TILES + TILES_DROP}px`,
      )
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(area)
    ro.observe(group)
    ro.observe(tiles)

    const scroller = scrollerOf(stage)
    // Where the browser has scroll-driven animations (Safari 26+), CSS runs
    // the whole transition off the scroll position on the compositor and this
    // effect never touches a frame of it — see `.ltm-home-stage` in styles/phone-home.css.
    // A recording of the script-driven version (2026-10-08) showed it updating
    // on every other frame: each tick changed an inherited custom property,
    // which restyled every element on the stage, and crossing the tap
    // threshold re-rendered Home in the middle of the motion. So:
    //  - the only per-scroll work left here is flipping whether the tiles
    //    take taps, written straight to the element, never through state;
    //  - the script-driven path survives as a fallback for a browser without
    //    scroll timelines, and is what sets `--p` there.
    const cssDriven =
      typeof CSS !== 'undefined' && CSS.supports('animation-timeline: view()')
    // The transition finishes over the first ~70% of the travel in whichever
    // direction the page is moving, so the snap's long settling tail happens
    // after everything has landed (fallback path; the CSS path encodes the
    // same idea in its animation-range).
    const TRAVEL = 0.7
    const EASE_MS = 40
    let frame = 0
    let lastP = 0
    let forward = true
    let target = 0
    let shown = 0
    let lastT = 0
    let tappable: boolean | null = null
    const readP = () => {
      const span = stage.offsetHeight || 1
      return Math.max(0, Math.min(1, (scroller?.scrollTop ?? 0) / span))
    }
    const setTappable = (on: boolean) => {
      if (on === tappable) return
      tappable = on
      tiles.style.pointerEvents = on ? 'auto' : 'none'
      if (on) tiles.removeAttribute('aria-hidden')
      else tiles.setAttribute('aria-hidden', 'true')
    }
    const tick = (t: number) => {
      frame = 0
      const p = readP()
      if (cssDriven) {
        setTappable(p > 0.6)
        return
      }
      if (p > lastP + 0.0005) forward = true
      else if (p < lastP - 0.0005) forward = false
      lastP = p
      target = forward ? Math.min(1, p / TRAVEL) : Math.max(0, (p - (1 - TRAVEL)) / TRAVEL)
      const dt = lastT ? Math.min(64, t - lastT) : 16
      lastT = t
      shown += (target - shown) * (1 - Math.exp(-dt / EASE_MS))
      if (Math.abs(target - shown) < 0.002) shown = target
      stage.style.setProperty('--p', shown.toFixed(4))
      setTappable(shown > 0.85)
      if (shown !== target) frame = requestAnimationFrame(tick)
      else lastT = 0
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(tick)
    }
    shown = readP()
    if (!cssDriven) stage.style.setProperty('--p', shown.toFixed(4))
    setTappable(shown > 0.85)
    scroller?.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      ro.disconnect()
      if (frame) cancelAnimationFrame(frame)
      scroller?.removeEventListener('scroll', onScroll)
    }
  }, [phone])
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
                <div className="flex h-full flex-col justify-center">
                  <div ref={welcomeGroupRef} className="mx-auto w-full max-w-3xl">
                    <div ref={sceneRef} className="ltm-home-scene">
                      <MoonSceneFitBlock />
                    </div>
                    <div className="mt-8">
                      <HomeWelcomeBlock theme={theme} showQuote airy stage />
                    </div>
                  </div>
                </div>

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
