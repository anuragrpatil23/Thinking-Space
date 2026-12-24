import { useEffect, useRef, useState, type RefObject } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import { isSlowMotionBlock } from '@/services/lego_blocks/units/motionPaceBlock'
import { pictureRateBlock } from '@/services/lego_blocks/units/pictureRateBlock'

/** A pause longer than this (the page was hidden) is not caught up with: the motion goes on from where it was. */
const LONGEST_STEP_MS = 250
/** While everything moves slowly, a picture sooner than this after the last one is left out: 15 a second. */
const SLOW_GAP_MS = 60

/**
 * Plays the CSS animations inside `ref` a few pictures a second instead of one per screen refresh.
 *
 * An endless CSS animation asks for a new picture at every refresh, 60 to 120 a second, for as long
 * as it is on screen, whatever it does (`steps()` does not change that). For decoration that never
 * ends that is a large part of a processor and of the graphics card, all day. Here the animations
 * are held, and a timer moves them on together: the same keyframes and timing, fewer pictures
 * (pictureRateBlock says how many, and half of them while all of it moves slowly). Nothing runs while it is off screen, its place is hidden or the
 * window is; with reduced motion it stands still.
 *
 * It rests too when nobody has touched the app for a while, and goes on at the next move of the
 * pointer or key.
 *
 * Not for something that ends or answers a person: those are CSS as ever.
 */
export function useSteppedMotionBlock(ref: RefObject<HTMLElement | null>): void {
  const [pace] = useState(() => pictureRateBlock())
  const [rate, setRate] = useState(pace.rate)
  const [onScreen, setOnScreen] = useState(true)
  const [resting, setResting] = useState(false)
  const lastRef = useRef<number | null>(null)
  const slowRef = useRef(false)

  useEffect(() => {
    let timer = 0
    let touchedAt = -Infinity
    const touched = () => {
      // Many a second while the pointer moves: once a second is enough
      if (performance.now() - touchedAt < 1000) return
      touchedAt = performance.now()
      window.clearTimeout(timer)
      timer = window.setTimeout(() => { touchedAt = -Infinity; setResting(true) }, pace.restAfterMs)
      setResting(false)
    }
    touched()
    const signs = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focus'] as const
    for (const sign of signs) window.addEventListener(sign, touched, { passive: true, capture: true })
    return () => {
      window.clearTimeout(timer)
      for (const sign of signs) window.removeEventListener(sign, touched, { capture: true })
    }
  }, [pace])

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => setOnScreen(entries[entries.length - 1].isIntersecting))
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])

  const step = () => {
    const now = performance.now()
    const gap = lastRef.current === null ? 0 : now - lastRef.current
    const wasSlow = slowRef.current
    if (wasSlow && gap < SLOW_GAP_MS) return
    const animations = ref.current?.getAnimations?.({ subtree: true }) ?? []
    lastRef.current = now
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    for (const animation of animations) {
      if (animation.playState === 'running') animation.pause()
      if (!still) animation.currentTime = Number(animation.currentTime ?? 0) + Math.min(gap, LONGEST_STEP_MS)
    }
    if (gap > 0 && gap <= LONGEST_STEP_MS * 2) setRate(pace.tick(wasSlow ? gap / 2 : gap))
    slowRef.current = isSlowMotionBlock(animations)
  }

  // Held from the first picture on, so it never plays freely until the first tick
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
  useEffect(step, [])
  useVisibleIntervalBlock(step, onScreen && !resting ? 1000 / rate : null, { runOnResume: false })
}
