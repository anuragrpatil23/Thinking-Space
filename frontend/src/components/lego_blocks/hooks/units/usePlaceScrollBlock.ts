import { createContext, useContext, useEffect, useLayoutEffect, useRef, type RefObject, type UIEvent } from 'react'
import { scrollParentBlock } from '@/components/lego_blocks/units/scrollParentBlock'

/**
 * Each place keeps its own position in the shell's shared scroller (`main`, which scrolls the page
 * on the iPhone). The scroller is one element for every place, so without this a place opened
 * after Home, scrolled 890pt down, opened 890pt down too and looked blank.
 *
 * `placeKey` names the place in front. A place that stays mounted (`keeps`) comes back where it
 * was left; any other place is drawn new, so it starts at the top. Positions are read from the
 * scroller's own scroll events (no timer), and put back before the first frame of the switch.
 */
export function usePlaceScrollBlock(scrollerRef: RefObject<HTMLElement | null>, placeKey: string, keeps: boolean): void {
  const positions = useRef(new Map<string, number>())
  const inFront = useRef(placeKey)
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const remember = () => { positions.current.set(inFront.current, scroller.scrollTop) }
    scroller.addEventListener('scroll', remember, { passive: true })
    return () => scroller.removeEventListener('scroll', remember)
  }, [scrollerRef])
  useLayoutEffect(() => {
    if (inFront.current === placeKey) return
    inFront.current = placeKey
    const scroller = scrollerRef.current
    if (!scroller) return
    const top = keeps ? positions.current.get(placeKey) ?? 0 : 0
    if (scroller.scrollTop !== top) scroller.scrollTop = top
    positions.current.set(placeKey, top)
  }, [keeps, placeKey, scrollerRef])
}

/** The shell's main, the one scroller every place shares (usePlaceScrollBlock is handed the same one). */
const SHELL_SCROLLER = 'main.ltm-app-main'

/**
 * A page pushed inside a place, as the iPhone pushes from a tab's list to its page (Settings,
 * F9; useWorkspaceShellBlock), shares the place's scroller, so it opened as far down as the
 * list had been scrolled, its title under the clock (found 2026-12-22 in Settings ▸ Accounts).
 * A pushed page opens at the top; Back gives the list the position it was left at, as a native
 * navigation stack does. Only while the place is in front.
 */
export function usePushedPageScrollBlock(pushed: boolean, active: boolean): void {
  const listTop = useRef(0)
  const was = useRef(pushed)
  useLayoutEffect(() => {
    if (was.current === pushed) return
    was.current = pushed
    const scroller = active ? document.querySelector<HTMLElement>(SHELL_SCROLLER) : null
    if (!scroller) return
    if (pushed) {
      listTop.current = scroller.scrollTop
      scroller.scrollTop = 0
    } else {
      scroller.scrollTop = listTop.current
    }
  }, [active, pushed])
}

/**
 * The same for a frame whose list and page scroll in boxes of their own (WorkspaceShellBlock). The list is taken
 * away while a page is open, so it came back at its top; the page's box stays, so the next page opened as far
 * down as the last one was left (both found 2026-12-25 in Settings).
 */
export function usePhoneStepScrollBlock(listMode: boolean, detailMode: boolean, pane?: RefObject<HTMLDivElement>) {
  const own = useRef<HTMLDivElement>(null)
  const page = pane ?? own
  const list = useRef<HTMLDivElement>(null)
  const listTop = useRef(0)
  useLayoutEffect(() => {
    if (listMode && list.current) list.current.scrollTop = listTop.current
  }, [listMode])
  useLayoutEffect(() => {
    if (detailMode && page.current) page.current.scrollTop = 0
  }, [detailMode, page])
  const onListScroll = (event: UIEvent<HTMLDivElement>) => { if (listMode) listTop.current = event.currentTarget.scrollTop }
  return { list, page, onListScroll }
}

/** Told by a page when it is drawn anew: its title, and how it is left if it knows. The answer is called when it goes. */
export type PageOpenedBlock = (title: string, leave: (() => void) | null) => () => void
/** The frame the page is in (usePageStepsBlock): on the iPhone it leads back from here to the page before. */
export const PageOpenedContext = createContext<PageOpenedBlock | null>(null)

/**
 * And for a page that takes another's place in the same box, such as a row's own page after the table it was opened
 * from: it opened as far down as the table stood. The ref goes on something in the page, which is drawn anew.
 */
export function usePageOpensAtTopBlock(title: string) {
  const inPage = useRef<HTMLElement>(null)
  const opened = useContext(PageOpenedContext)
  const named = useRef(title)
  named.current = title
  useLayoutEffect(() => {
    scrollParentBlock(inPage.current)?.scrollTo?.({ top: 0 })
    return opened?.(named.current, null)
  }, [opened])
  return inPage
}

/** For a page that lies over the one it was opened from and has a way back of its own. Null where it is no page (a side panel). */
export function usePageOverPageBlock(title: string | null, onBack: (() => void) | null) {
  const opened = useContext(PageOpenedContext)
  const now = useRef({ title, onBack })
  now.current = { title, onBack }
  const isPage = title !== null
  useLayoutEffect(() => {
    if (isPage) return opened?.(now.current.title ?? '', now.current.onBack && (() => now.current.onBack?.()))
  }, [isPage, opened])
}
