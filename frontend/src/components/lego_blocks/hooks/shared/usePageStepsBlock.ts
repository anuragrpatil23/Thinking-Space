import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { PageOpenedBlock } from '@/components/lego_blocks/hooks/units/usePlaceScrollBlock'
import { nativeStepsChangedBlock } from '@/services/lego_blocks/units/nativeStepsBlock'

interface OpenPage { address: string; title: string }
/** A page that another one was opened from: where it is, how far down it stood, and, where the address does not say what is open, how to leave. */
interface PageStep { address: string; top: number; from: OpenPage | null; to: OpenPage | null; leave: (() => void) | null }

export interface PageStepsBlock {
  /** The box the page scrolls in. */
  pane: RefObject<HTMLDivElement>
  /** For the page's own context: a page that is drawn anew says so. */
  opened: PageOpenedBlock
  /** On the pane: from where the person went, and that it was from the page. */
  presses: { onPointerDownCapture: (event: PointerEvent) => void; onKeyDownCapture: (event: KeyboardEvent) => void }
}

/**
 * The iPhone's steps inside a tab: a row's own page leads back to the table it was opened from, at the place it had
 * scrolled to, and only then to the tab's list. A tab says nothing for it. A step is a press in the page after which
 * the address is another and another page is drawn (a TabPageBlock or a BoardPageBlock, of another title); a
 * BoardPageBlock is one also without an address of its own, as it says itself how it is left. So a filter, a sort or a panel is
 * none: the page stays. Nor is the search, a tab's card or a link from elsewhere: the press was not in the page, and
 * Back leads to the list from there. A page's own way back, to an address that is a step, takes that step off.
 */
export function usePageStepsBlock(enabled: boolean, inFront: boolean) {
  const location = useLocation()
  const navigate = useNavigate()
  const address = `${location.pathname}${location.search}${location.hash}`
  const pane = useRef<HTMLDivElement>(null)
  const steps = useRef<PageStep[]>([])
  const [depth, setDepth] = useState(0)
  const pressed = useRef<{ top: number } | null>(null)
  // A record can lie over its list, which stays drawn. The last to go is kept: the next may still be on its way.
  const pages = useRef<{ open: OpenPage[]; gone: OpenPage | null }>({ open: [], gone: null })
  const goingBack = useRef<PageStep | null>(null)
  const stopSettling = useRef(() => {})

  const now = useRef({ address, isOn: enabled && inFront })
  now.current = { address, isOn: enabled && inFront }

  const setSteps = useCallback((next: PageStep[]) => {
    if (next.length === 0 && steps.current.length === 0) return
    steps.current = next
    setDepth(next.length)
    nativeStepsChangedBlock()
  }, [])

  const opened = useCallback<PageOpenedBlock>((title, leave) => {
    const { address: at, isOn } = now.current
    const { open, gone } = pages.current
    const from = open[open.length - 1] ?? gone
    const mine = { address: at, title }
    open.push(mine)
    stopSettling.current()
    if (isOn && from) {
      const back = goingBack.current
      const known = from.address === at ? -1 : steps.current.map(step => step.address).lastIndexOf(at)
      const to = back?.address === at ? back : steps.current[known]
      if (known >= 0) setSteps(steps.current.slice(0, known))
      else if (to || from.title === title) { /* gone back to, or the same page drawn anew */ }
      else if (from.address !== at && !pressed.current) setSteps([])
      else if (pressed.current && (from.address !== at || leave)) {
        setSteps([...steps.current, { address: from.address, top: pressed.current.top, from, to: mine, leave: from.address === at ? leave : null }])
      }
      if (to) stopSettling.current = scrollBackBlock(pane.current, to.top)
      goingBack.current = null
      if (from.address !== at) pressed.current = null
    }
    return () => {
      open.splice(open.indexOf(mine), 1)
      if (open.length === 0) pages.current.gone = mine
      const left = steps.current.findIndex(step => step.leave && step.to === mine)
      if (left >= 0) setSteps(steps.current.slice(0, left))
    }
  }, [setSteps])

  useEffect(() => {
    const { open } = pages.current
    const shown = open[open.length - 1]
    if (!inFront || !shown) return
    // The list that stayed under a record is seen again
    const under = steps.current.findIndex(step => step.from === shown)
    if (under >= 0) setSteps(steps.current.slice(0, under))
    // A page that stays while its address changes (a filter, a panel) is at the new one
    shown.address = address
  }, [address, inFront, setSteps])

  // The list was gone back to, or a page chosen in it.
  useEffect(() => { setSteps([]) }, [enabled, setSteps])

  // Before the pane's own: a press anywhere else is not from the page.
  useEffect(() => {
    if (!enabled || !inFront) return
    const elsewhere = () => { pressed.current = null }
    window.addEventListener('pointerdown', elsewhere, true)
    window.addEventListener('keydown', elsewhere, true)
    return () => {
      window.removeEventListener('pointerdown', elsewhere, true)
      window.removeEventListener('keydown', elsewhere, true)
      pressed.current = null
    }
  }, [enabled, inFront])

  // Pages that change without being drawn anew have no moment of their own: theirs is the step's.
  const nextTop = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (nextTop.current === null) return
    stopSettling.current()
    if (pane.current) pane.current.scrollTop = 0
    stopSettling.current = scrollBackBlock(pane.current, nextTop.current)
    nextTop.current = null
  }, [depth])

  /** For a frame that changes its page by itself, and knows how to change it back. No step when the press was not in the page. */
  const stepInto = useCallback((leave: () => void) => {
    if (!pressed.current) return
    nextTop.current = 0
    setSteps([...steps.current, { address: now.current.address, top: pressed.current.top, from: null, to: null, leave }])
    pressed.current = null
  }, [setSteps])

  /** One page back. False when the page on screen was opened from the list. */
  const back = useCallback(() => {
    const step = steps.current[steps.current.length - 1]
    if (!step) return false
    if (step.to) goingBack.current = step
    else nextTop.current = step.top
    setSteps(steps.current.slice(0, -1))
    if (step.leave) step.leave()
    else navigate(step.address)
    return true
  }, [navigate, setSteps])

  const frame = useMemo<PageStepsBlock>(() => {
    const press = () => { pressed.current = { top: pane.current?.scrollTop ?? 0 } }
    return { pane, opened, presses: { onPointerDownCapture: press, onKeyDownCapture: press } }
  }, [opened])
  return { pages: frame, depth, count: () => steps.current.length, back, stepInto }
}

/** Puts the page where it stood, also when its rows are still on their way; a touch ends the wait. */
function scrollBackBlock(pane: HTMLElement | null, top: number): () => void {
  if (!pane || top <= 0) return () => {}
  const isThere = () => { pane.scrollTop = top; return Math.abs(pane.scrollTop - top) <= 1 }
  if (isThere() || typeof ResizeObserver === 'undefined') return () => {}
  const stop = () => { grows.disconnect(); pane.removeEventListener('pointerdown', stop, true) }
  const grows = new ResizeObserver(() => { if (isThere()) stop() })
  for (const part of pane.children) grows.observe(part)
  pane.addEventListener('pointerdown', stop, true)
  return stop
}
