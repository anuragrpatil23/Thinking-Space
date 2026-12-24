import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject } from 'react'
import { useNavigate } from 'react-router-dom'
import type { WorkspaceTabsAction } from '@/components/lego_blocks/units/workspaceTabsStateBlock'
import { type AppWorkspaceTab, createWorkspaceTabId, normalizeTabRoute, routeAfterMoveBlock } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import { useTabPicturesBlock } from '@/components/lego_blocks/hooks/shared/useTabPicturesBlock'
import { onPathMovedBlock } from '@/services/lego_blocks/units/pathMovedBlock'
import { perfTraceEnabled } from '@/services/lego_blocks/units/perfTraceBlock'

/** A tab that was brought to the front, and the address the window still has to go to for it. */
export type PendingTabNavigationBlock = { tabId: string; route: string } | null

/** Opening, choosing and closing a tab: each brings a tab to the front and takes the window to its address. */
export function useWorkspaceTabNavigationBlock({ workspaceTabs, activeWorkspaceTabId, currentRoute, dispatch, pendingRef }: {
  workspaceTabs: AppWorkspaceTab[]
  activeWorkspaceTabId: string
  currentRoute: string
  dispatch: Dispatch<WorkspaceTabsAction>
  pendingRef: MutableRefObject<PendingTabNavigationBlock>
}) {
  const navigate = useNavigate()
  const leavingTab = useTabPicturesBlock(activeWorkspaceTabId)
  const tabSwitchPerfRef = useRef<{ tabId: string; label: string; route: string; clickAt: number } | null>(null)

  // Pending navigation resolver — once the active tab matches the pending
  // route OR the pending tab is gone, clear the ref.
  useEffect(() => {
    const pending = pendingRef.current
    if (!pending) return
    if (activeWorkspaceTabId !== pending.tabId) return
    if (!workspaceTabs.some(t => t.id === pending.tabId)) {
      pendingRef.current = null
      return
    }
    const normalizedCurrentRoute = normalizeTabRoute(currentRoute)
    if (normalizedCurrentRoute !== pending.route) {
      navigate(pending.route)
      return
    }
    pendingRef.current = null
  }, [activeWorkspaceTabId, currentRoute, dispatch, navigate, pendingRef, workspaceTabs])

  // External "open route in new tab" event.
  useEffect(() => {
    const onOpenRouteInNewTab = (event: Event) => {
      const customEvent = event as CustomEvent<string>
      const route = normalizeTabRoute(customEvent.detail ?? '/')
      const tab: AppWorkspaceTab = { id: createWorkspaceTabId(), route }
      pendingRef.current = { tabId: tab.id, route }
      leavingTab()
      dispatch({ type: 'appendTab', tab })
    }
    window.addEventListener('ltm:workspace-open-route-in-new-tab', onOpenRouteInNewTab as EventListener)
    return () => {
      window.removeEventListener('ltm:workspace-open-route-in-new-tab', onOpenRouteInNewTab as EventListener)
    }
  }, [dispatch, leavingTab, pendingRef])

  // A file or folder open in a tab was renamed or moved: the tab follows. The front one follows by itself
  // (useDocumentStageBlock) when it was done here, and is taken there when it was done in another window.
  useEffect(() => onPathMovedBlock((move, isFromHere) => {
    dispatch({ type: 'followMove', move, exceptTabId: activeWorkspaceTabId })
    const front = routeAfterMoveBlock(currentRoute, move)
    if (!isFromHere && front !== currentRoute) navigate(front, { replace: true })
  }), [activeWorkspaceTabId, currentRoute, dispatch, navigate])

  // The place is part of opening the tab: gone to afterwards, the resolver above takes it for astray and goes back.
  const createTabAt = useCallback((route: string) => {
    const tab: AppWorkspaceTab = { id: createWorkspaceTabId(), route }
    pendingRef.current = { tabId: tab.id, route: normalizeTabRoute(route) }
    leavingTab()
    dispatch({ type: 'appendTab', tab })
    navigate(route)
  }, [dispatch, leavingTab, navigate, pendingRef])
  const handleCreateWorkspaceTab = useCallback(() => createTabAt('/'), [createTabAt])

  const handleSelectWorkspaceTab = useCallback((tabId: string) => {
    if (tabId === activeWorkspaceTabId) return
    const target = workspaceTabs.find(t => t.id === tabId)
    if (!target) return
    leavingTab()
    if (perfTraceEnabled()) {
      tabSwitchPerfRef.current = {
        tabId,
        label: target.label ?? tabId,
        route: target.route,
        clickAt: performance.now(),
      }
    }
    if (target.route !== currentRoute) {
      pendingRef.current = {
        tabId,
        route: normalizeTabRoute(target.route),
      }
    } else if (pendingRef.current?.tabId === tabId) {
      pendingRef.current = null
    }
    dispatch({ type: 'setActiveTab', tabId })
    if (target.route !== currentRoute) {
      navigate(target.route)
    }
  }, [activeWorkspaceTabId, currentRoute, dispatch, leavingTab, navigate, pendingRef, workspaceTabs])

  /** The tab that shows this place, brought to the front, or a new one: for a place there is only one of. */
  const openPlaceInTab = useCallback((route: string) => {
    if (currentRoute === route) return
    const there = workspaceTabs.find(tab => tab.route === route && tab.id !== activeWorkspaceTabId)
    if (there) handleSelectWorkspaceTab(there.id)
    else createTabAt(route)
  }, [activeWorkspaceTabId, createTabAt, currentRoute, handleSelectWorkspaceTab, workspaceTabs])

  /** At a start, to where the app was left: the tab that shows it, or this one. */
  const goBackTo = useCallback((route: string) => {
    const there = workspaceTabs.find(tab => tab.route === normalizeTabRoute(route) && tab.id !== activeWorkspaceTabId)
    if (there) handleSelectWorkspaceTab(there.id)
    else navigate(route, { replace: true })
  }, [activeWorkspaceTabId, handleSelectWorkspaceTab, navigate, workspaceTabs])

  const handleCloseWorkspaceTab = useCallback((tabId: string) => {
    if (workspaceTabs.length <= 1) return
    if (pendingRef.current?.tabId === tabId) {
      pendingRef.current = null
    }
    const closeIndex = workspaceTabs.findIndex(t => t.id === tabId)
    if (closeIndex === -1) return
    const nextTabs = workspaceTabs.filter(t => t.id !== tabId)
    const nextActive = tabId === activeWorkspaceTabId
      ? (nextTabs[Math.max(0, closeIndex - 1)] ?? nextTabs[0])
      : null
    dispatch({ type: 'removeTab', tabId })
    if (!nextActive) return
    if (nextActive.route !== currentRoute) {
      pendingRef.current = {
        tabId: nextActive.id,
        route: normalizeTabRoute(nextActive.route),
      }
      navigate(nextActive.route)
    }
  }, [activeWorkspaceTabId, currentRoute, dispatch, navigate, pendingRef, workspaceTabs])

  return { tabSwitchPerfRef, openPlaceInTab, goBackTo, handleCreateWorkspaceTab, handleSelectWorkspaceTab, handleCloseWorkspaceTab }
}
