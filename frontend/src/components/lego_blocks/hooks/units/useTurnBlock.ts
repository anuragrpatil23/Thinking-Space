import { useCallback, useRef, useState, type RefObject } from 'react'

const AWAY = 'perspective(2200px) scale(0.95) rotateY(89deg)'
const FROM = 'perspective(2200px) scale(0.95) rotateY(-89deg)'
const FLAT = 'perspective(2200px) scale(1) rotateY(0deg)'

/**
 * A card with two sides that turns over to show the other: half a turn, the
 * other side is put in while the card is edge on, the other half. With Reduce
 * Motion, or `atOnce`, it changes at once.
 */
export function useTurnBlock<Side extends string>(card: RefObject<HTMLElement | null>, first: Side): [Side, (to: Side, atOnce?: boolean) => void] {
  const [side, setSide] = useState(first)
  const now = useRef(first)
  const turn = useCallback((to: Side, atOnce = false) => {
    if (now.current === to) return
    now.current = to
    const element = card.current
    const isStill = atOnce || !element?.animate || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
    if (isStill) { setSide(to); return }
    element.animate({ transform: [FLAT, AWAY] }, { duration: 200, easing: 'cubic-bezier(.6,0,.9,.4)', fill: 'forwards' }).finished.then((half) => {
      setSide(now.current)
      requestAnimationFrame(() => {
        element.animate({ transform: [FROM, FLAT] }, { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' })
        half.cancel()
      })
    }, () => setSide(now.current))
  }, [card])
  return [side, turn]
}
