// Back / forward for the workspace tabs, app-wide.
//
// Every surface keeps where it is in the route (the open file, the web site,
// the organizer tab), so following a link, clicking the tree, ⌘K or the rail all
// end as a route change on the active tab. This hook records each one into that
// tab's own history (navigationHistoryBlock) and steps back through it. It binds
// ⌘[ / ⌘] (Ctrl elsewhere), the mouse's back/forward buttons and the macOS
// two-finger swipe (which a web page on screen gets first).
//
// Two things must not become history: the moment a tab switch is still on its way
// to the new tab's route (pendingNavigationRef says so), and a Back target that
// redirected somewhere else (rewritten in place instead of pushed).

import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { normalizeTabRoute } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import { isAtTabStartBlock, tabStartOfBlock } from '@/services/lego_blocks/units/tabStartBlock'
import { isWindowMagnifiedBlock } from '@/services/lego_blocks/units/pinchMagnifyBlock'
import { placeTitleOfBlock } from '@/services/lego_blocks/units/placeTitleBlock'
import { markHistoryArrivalBlock } from '@/components/lego_blocks/hooks/useScrollMemoryBlock'
import {
  emptyNavigationHistoryBlock,
  listBackPlacesBlock,
  canStepNavigationBlock,
  noteRecentVisitBlock,
  recordNavigationVisitBlock,
  replaceNavigationCurrentBlock,
  stepNavigationBlock,
  stepsToWhereCameFromBlock,
  type NavigationHistoryBlock,
} from '@/services/lego_blocks/units/navigationHistoryBlock'

export interface WorkspaceTabHistoryInputsBlock {
  activeTabId: string
  currentRoute: string
  tabIds: string[]
  pendingNavigationRef: React.MutableRefObject<{ tabId: string; route: string } | null>
}

/** Where Back can go from here, for its menu. */
export interface BackPlacesBlock {
  /** The start of the personal tab on screen; null at the start, and on a page that keeps no place. */
  start: string | null
  /** The nearest first. `title` is what the page called itself, if it said. */
  places: Array<{ route: string; steps: number; title: string | null }>
}

export interface WorkspaceTabHistoryBlockApi {
  canGoBack: boolean
  canGoForward: boolean
  goBack: () => void
  /** Several steps at once, as pressing Back that often. */
  goBackBy: (steps: number) => void
  goForward: () => void
  /** Asked when the menu opens, so nothing is drawn again as places come and go. */
  getBackPlaces: () => BackPlacesBlock
  /** Places visited in any tab, most recent first, each once (⌘K's Recent). */
  getRecentVisits: () => string[]
}

/**
 * The macOS two-finger swipe, offered to whatever is on screen before it moves
 * history: a cancelable window event with `{ direction: 'back' | 'forward' }`.
 * A listener that handles it (the web view going back in its own page history,
 * UrlDocumentBlock) calls preventDefault; otherwise the tab's history moves.
 */
export const SWIPE_NAVIGATE_EVENT_BLOCK = 'ltm:swipe-navigate'

// An address a page rewrites in place (useRouteStateBlock: filling in where it is, or correcting a
// choice that is gone): it replaces the tab's current step instead of adding one.
let replaceNextRoute: string | null = null
export function noteRouteReplaceBlock(route: string): void {
  replaceNextRoute = route
}

let leave: (() => boolean) | null = null
/** The iPhone's Back out of a file: to the page it was opened from, when that is not its own list. False: there is none. */
export const leaveToWhereCameFromBlock = (): boolean => leave?.() ?? false

const IS_MAC = typeof navigator !== 'undefined'
  && /(Mac|iPhone|iPad|iPod)/i.test(navigator.platform || navigator.userAgent || '')

export function useWorkspaceTabHistoryBlock(inputs: WorkspaceTabHistoryInputsBlock): WorkspaceTabHistoryBlockApi {
  const { activeTabId, currentRoute, tabIds, pendingNavigationRef } = inputs
  const navigate = useNavigate()
  const historiesRef = useRef(new Map<string, NavigationHistoryBlock>())
  const expectedStepRef = useRef<{ tabId: string; route: string } | null>(null)
  const recentVisitsRef = useRef<string[]>([])
  const [flags, setFlags] = useState({ canGoBack: false, canGoForward: false })

  const publishFlags = useCallback((tabId: string) => {
    const history = historiesRef.current.get(tabId) ?? emptyNavigationHistoryBlock()
    const next = { canGoBack: canStepNavigationBlock(history, -1), canGoForward: canStepNavigationBlock(history, 1) }
    setFlags(prev => (prev.canGoBack === next.canGoBack && prev.canGoForward === next.canGoForward ? prev : next))
  }, [])

  useEffect(() => {
    if (!activeTabId) return
    const route = normalizeTabRoute(currentRoute)
    const pending = pendingNavigationRef.current
    // Mid tab-switch: the route still belongs to the tab we left.
    if (pending && pending.tabId === activeTabId && pending.route !== route) {
      publishFlags(activeTabId)
      return
    }
    const history = historiesRef.current.get(activeTabId) ?? emptyNavigationHistoryBlock()
    const expected = expectedStepRef.current
    let next: NavigationHistoryBlock
    if (replaceNextRoute !== null && normalizeTabRoute(replaceNextRoute) === route) {
      replaceNextRoute = null
      next = replaceNavigationCurrentBlock(history, route)
    } else if (expected && expected.tabId === activeTabId) {
      expectedStepRef.current = null
      next = route === expected.route ? history : replaceNavigationCurrentBlock(history, route)
    } else {
      expectedStepRef.current = null
      next = recordNavigationVisitBlock(history, route)
    }
    historiesRef.current.set(activeTabId, next)
    recentVisitsRef.current = noteRecentVisitBlock(recentVisitsRef.current, next.entries[next.index] ?? route)
    publishFlags(activeTabId)
  }, [activeTabId, currentRoute, pendingNavigationRef, publishFlags])

  // Closed tabs take their history with them.
  const tabIdsKey = tabIds.join('\n')
  useEffect(() => {
    const live = new Set(tabIdsKey.split('\n'))
    for (const tabId of historiesRef.current.keys()) {
      if (!live.has(tabId)) historiesRef.current.delete(tabId)
    }
  }, [tabIdsKey])

  const step = useCallback((delta: number) => {
    if (!activeTabId) return
    const history = historiesRef.current.get(activeTabId)
    if (!history) return
    const result = stepNavigationBlock(history, delta)
    if (!result) return
    historiesRef.current.set(activeTabId, result.history)
    expectedStepRef.current = { tabId: activeTabId, route: result.route }
    publishFlags(activeTabId)
    markHistoryArrivalBlock(result.route)
    navigate(result.route)
  }, [activeTabId, navigate, publishFlags])

  const goBackBy = useCallback((steps: number) => step(-steps), [step])
  const goBack = useCallback(() => step(-1), [step])
  const goForward = useCallback(() => step(1), [step])
  useEffect(() => {
    const go = () => {
      const steps = stepsToWhereCameFromBlock(historiesRef.current.get(activeTabId) ?? emptyNavigationHistoryBlock())
      if (steps !== null) goBackBy(steps)
      return steps !== null
    }
    leave = go
    return () => { if (leave === go) leave = null }
  }, [activeTabId, goBackBy])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Bubble phase, after editors: CodeMirror's own ⌘[ (outdent) wins inside a note being edited.
      if (event.defaultPrevented || event.altKey || event.shiftKey) return
      const mod = IS_MAC ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
      if (!mod) return
      if (event.code !== 'BracketLeft' && event.code !== 'BracketRight') return
      event.preventDefault()
      if (event.code === 'BracketLeft') goBack()
      else goForward()
    }
    // Mouse side buttons: 3 = back, 4 = forward.
    const onMouseUp = (event: MouseEvent) => {
      if (event.button !== 3 && event.button !== 4) return
      event.preventDefault()
      if (event.button === 3) goBack()
      else goForward()
    }
    // BrowserWindow 'swipe' (setupWindowSwipeNavigation): left is back, right is forward.
    const stopSwipe = (window.electronAPI as unknown as {
      onWebviewSwipe?: (cb: (dir: 'left' | 'right') => void) => () => void
    } | undefined)?.onWebviewSwipe?.((swipe) => {
      // Two fingers sideways slide a magnified window; they do not leave the page
      if (isWindowMagnifiedBlock()) return
      const direction = swipe === 'left' ? 'back' : 'forward'
      const offer = new CustomEvent(SWIPE_NAVIGATE_EVENT_BLOCK, { detail: { direction }, cancelable: true })
      if (!window.dispatchEvent(offer)) return
      if (direction === 'back') goBack()
      else goForward()
    })
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      stopSwipe?.()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [goBack, goForward])

  const getBackPlaces = useCallback((): BackPlacesBlock => {
    const start = tabStartOfBlock(currentRoute)
    const history = historiesRef.current.get(activeTabId) ?? emptyNavigationHistoryBlock()
    return {
      start: start !== null && !isAtTabStartBlock(currentRoute, start) ? start : null,
      places: listBackPlacesBlock(history).map(place => ({ ...place, title: placeTitleOfBlock(place.route) })),
    }
  }, [activeTabId, currentRoute])

  const getRecentVisits = useCallback(() => recentVisitsRef.current, [])

  return { canGoBack: flags.canGoBack, canGoForward: flags.canGoForward, goBack, goBackBy, goForward, getBackPlaces, getRecentVisits }
}
