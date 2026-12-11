// Back / forward for the workspace tabs, app-wide.
//
// Every surface keeps where it is in the route (the open file, the web site,
// the organizer tab), so following a link, clicking the tree, ⌘K or the rail all
// end as a route change on the active tab. This hook records each one into that
// tab's own history (navigationHistoryBlock) and steps back through it. It binds
// ⌘[ / ⌘] (Ctrl elsewhere) and the mouse's back/forward buttons.
//
// Two things must not become history: the moment a tab switch is still on its way
// to the new tab's route (pendingNavigationRef says so), and a Back target that
// redirected somewhere else (rewritten in place instead of pushed).

import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { normalizeTabRoute } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import {
  emptyNavigationHistoryBlock,
  canStepNavigationBlock,
  recordNavigationVisitBlock,
  replaceNavigationCurrentBlock,
  stepNavigationBlock,
  type NavigationHistoryBlock,
} from '@/services/lego_blocks/units/navigationHistoryBlock'

export interface WorkspaceTabHistoryInputsBlock {
  activeTabId: string
  currentRoute: string
  tabIds: string[]
  pendingNavigationRef: React.MutableRefObject<{ tabId: string; route: string } | null>
}

export interface WorkspaceTabHistoryBlockApi {
  canGoBack: boolean
  canGoForward: boolean
  goBack: () => void
  goForward: () => void
}

const IS_MAC = typeof navigator !== 'undefined'
  && /(Mac|iPhone|iPad|iPod)/i.test(navigator.platform || navigator.userAgent || '')

export function useWorkspaceTabHistoryBlock(inputs: WorkspaceTabHistoryInputsBlock): WorkspaceTabHistoryBlockApi {
  const { activeTabId, currentRoute, tabIds, pendingNavigationRef } = inputs
  const navigate = useNavigate()
  const historiesRef = useRef(new Map<string, NavigationHistoryBlock>())
  const expectedStepRef = useRef<{ tabId: string; route: string } | null>(null)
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
    if (expected && expected.tabId === activeTabId) {
      expectedStepRef.current = null
      next = route === expected.route ? history : replaceNavigationCurrentBlock(history, route)
    } else {
      expectedStepRef.current = null
      next = recordNavigationVisitBlock(history, route)
    }
    historiesRef.current.set(activeTabId, next)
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
    navigate(result.route)
  }, [activeTabId, navigate, publishFlags])

  const goBack = useCallback(() => step(-1), [step])
  const goForward = useCallback(() => step(1), [step])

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
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [goBack, goForward])

  return { canGoBack: flags.canGoBack, canGoForward: flags.canGoForward, goBack, goForward }
}
