import { useCallback, useEffect, useRef, useState } from 'react'
import { fitHomeStageBlock } from '@/components/lego_blocks/units/homeStageFitBlock'
import { fitHomeTilesBlock } from '@/components/lego_blocks/units/homeTilesFitBlock'

export function scrollerOfBlock(stage: HTMLElement): HTMLElement | null {
  let at = stage.parentElement
  while (at && !/^(auto|scroll)$/.test(getComputedStyle(at).overflowY)) at = at.parentElement
  return at
}

/** The iPhone's Home as one pinned stage: the elements it measures and moves, for HomeFlatOrch to draw. `showsToday`: with today's card. */
export function useHomeStageBlock(phone: boolean, showsToday: boolean) {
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
  const todayRef = useRef<HTMLDivElement | null>(null)
  // The one state: the first touch, before anything moves. What the second screen reads waits for it. VoiceOver and a
  // wheel move the page without a touch: then the scroll says it.
  const [isTouched, setTouched] = useState(false)
  const touch = useCallback(() => setTouched(true), [])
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
      if (todayRef.current) fitHomeStageBlock(stage, area, group, todayRef.current)
      const areaH = area.clientHeight
      const sceneH = scene.offsetHeight
      // offsetTop is layout position, untouched by the transforms in play.
      const restTop = group.offsetTop
      const place = showsToday && fitHomeTilesBlock({ stage, tiles, sceneTall: sceneH, screenTall: stage.offsetHeight })
      if (place) {
        stage.style.setProperty('--d-scene', `${place.sceneTop - restTop}px`)
        stage.style.setProperty('--d-title', `${place.titleTop - (title as HTMLElement).offsetTop}px`)
        stage.style.setProperty('--tiles-top', `${place.tilesTop}px`)
        return
      }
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
    if (todayRef.current) ro.observe(todayRef.current)

    const scroller = scrollerOfBlock(stage)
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
      if (todayRef.current) todayRef.current.inert = on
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
      touch()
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
  }, [phone, showsToday, touch])
  return { stageRef, stageAreaRef, welcomeGroupRef, sceneRef, tilesRef, todayRef, isTouched, touch }
}
