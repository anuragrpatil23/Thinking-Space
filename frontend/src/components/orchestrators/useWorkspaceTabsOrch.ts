// Workspace tabs + persistent surface orchestrator.
//
// Owns the state behind the app-shell tab strip and the per-route
// "persistent surface" mounts (personal tabs that stay loaded, thinking space),
// and keeps it in step with the address. Its parts: the state and its one reducer
// (workspaceTabsStateBlock), going from tab to tab (useWorkspaceTabNavigationBlock)
// and saving (useWorkspaceTabsStorageBlock).
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import {
  type AppWorkspaceTab,
  createWorkspaceTabId,
  getTabLabel,
  normalizeTabRoute,
  parseTabRoute,
  resolvePreferredSameRouteTabLabel,
} from '../../services/lego_blocks/integrations/workspaceTabsBlock'
import { onFileMovedBlock } from '../../services/lego_blocks/units/openFilesBlock'
import type { WindowContextBlock } from '../../services/lego_blocks/units/windowContextBlock'
import { type PendingTabNavigationBlock, useWorkspaceTabNavigationBlock } from '../lego_blocks/hooks/shared/useWorkspaceTabNavigationBlock'
import { useWorkspaceTabsStorageBlock } from '../lego_blocks/hooks/shared/useWorkspaceTabsStorageBlock'
import { nameWindowBlock } from '../lego_blocks/units/windowPartsBlock'
import { keptTabAddressBlock, openWorkspaceTabsBlock, reduceWorkspaceTabsBlock, type WorkspaceTabsPersistentMounts } from '../lego_blocks/units/workspaceTabsStateBlock'

const NO_KEPT_ROUTES: Readonly<Record<string, string>> = {}

export interface WorkspaceTabsOrchInputs {
  windowContext: WindowContextBlock
  location: { pathname: string; search: string }
  currentRoute: string
  routeLabelByPath: Map<string, string>
}

export interface WorkspaceTabsOrchApi {
  // raw state
  workspaceTabs: AppWorkspaceTab[]
  activeWorkspaceTabId: string
  activeWorkspaceTab: AppWorkspaceTab | null
  persistentThinkingSpaceTabIds: string[]
  persistentRouteMounts: WorkspaceTabsPersistentMounts
  mountedTabIdSet: Set<string>

  // route booleans (derived from location.pathname; kept here so they stay
  // in sync with the persistent-surface logic that reads them)
  isNewThoughtRoute: boolean
  isThinkingSpaceRoute: boolean
  usesPersistentRouteSurface: boolean

  // augmented surface arrays (always include active tab even before record effect runs)
  activeThinkingSpaceTabIds: string[]
  /** Where the front app tab last was in each personal tab that stays loaded, by the tab's address. */
  keptTabRoutes: Readonly<Record<string, string>>

  // labels
  activeWorkspaceTabDisplayRoute: string
  derivedActiveWorkspaceTabLabel: string
  activeWorkspaceTabLabel: string

  // refs (stable identity)
  pendingWorkspaceTabNavigationRef: React.MutableRefObject<PendingTabNavigationBlock>
  activeWorkspaceTabIdRef: React.MutableRefObject<string>
  tabSwitchPerfRef: React.MutableRefObject<{ tabId: string; label: string; route: string; clickAt: number } | null>

  // handlers
  handleCreateWorkspaceTab: () => void
  openPlaceInTab: (route: string) => void
  goBackTo: (route: string) => void
  handleSelectWorkspaceTab: (tabId: string) => void
  handleCloseWorkspaceTab: (tabId: string) => void
  syncActiveWorkspaceTabLabel: (pathname: string, nextLabel: string) => void
}

export function useWorkspaceTabsOrch(inputs: WorkspaceTabsOrchInputs): WorkspaceTabsOrchApi {
  const {
    windowContext,
    location,
    currentRoute,
    routeLabelByPath,
  } = inputs

  const initialContextRef = useRef(windowContext)
  const initialRouteRef = useRef(currentRoute)
  const initialPathnameRef = useRef(location.pathname)

  const [state, dispatch] = useReducer(
    reduceWorkspaceTabsBlock,
    null,
    () => openWorkspaceTabsBlock(initialContextRef.current, initialRouteRef.current, initialPathnameRef.current),
  )

  const {
    workspaceTabs,
    activeWorkspaceTabId,
    persistentThinkingSpaceTabIds,
    keptRouteByTabId,
    persistentRouteMounts,
  } = state

  const pendingWorkspaceTabNavigationRef = useRef<PendingTabNavigationBlock>(null)
  const activeWorkspaceTabIdRef = useRef(activeWorkspaceTabId)
  const currentRouteRef = useRef(currentRoute)

  // Derived route flags
  const pathname = location.pathname
  const isNewThoughtRoute = pathname === '/new-thought'
  const isThinkingSpaceRoute = pathname === '/thinking-space'
  // Personal tabs with `keepMounted` (F9) are kept by KeptPlacesBlock (AppRoutesBlock).
  const activeKeptTab = keptTabAddressBlock(pathname)
  const usesPersistentRouteSurface = isNewThoughtRoute || isThinkingSpaceRoute

  const mountedTabIdSet = useMemo(
    () => new Set(workspaceTabs.map(t => t.id)),
    [workspaceTabs],
  )

  const activeWorkspaceTab = useMemo(
    () => workspaceTabs.find(t => t.id === activeWorkspaceTabId) ?? null,
    [activeWorkspaceTabId, workspaceTabs],
  )

  useEffect(() => {
    activeWorkspaceTabIdRef.current = activeWorkspaceTabId
    currentRouteRef.current = currentRoute
  }, [activeWorkspaceTabId, currentRoute])

  const activeWorkspaceTabDisplayRoute = useMemo(() => {
    const pending = pendingWorkspaceTabNavigationRef.current
    if (pending && pending.tabId === activeWorkspaceTabId) return pending.route
    return currentRoute
  }, [activeWorkspaceTabId, currentRoute])

  const derivedActiveWorkspaceTabLabel = useMemo(
    () => getTabLabel(activeWorkspaceTabDisplayRoute, routeLabelByPath),
    [activeWorkspaceTabDisplayRoute, routeLabelByPath],
  )

  const activeWorkspaceTabLabel = useMemo(
    () => resolvePreferredSameRouteTabLabel(activeWorkspaceTab?.label, derivedActiveWorkspaceTabLabel),
    [activeWorkspaceTab?.label, derivedActiveWorkspaceTabLabel],
  )
  useEffect(() => nameWindowBlock(activeWorkspaceTabLabel), [activeWorkspaceTabLabel])

  // Augmented surface arrays — include active tab eagerly while the record
  // effect catches up. Mirrors the inline useMemos from the previous App.tsx.
  const activeThinkingSpaceTabIds = useMemo(
    () => (isThinkingSpaceRoute && activeWorkspaceTabId && !persistentThinkingSpaceTabIds.includes(activeWorkspaceTabId)
      ? [...persistentThinkingSpaceTabIds, activeWorkspaceTabId]
      : persistentThinkingSpaceTabIds),
    [activeWorkspaceTabId, isThinkingSpaceRoute, persistentThinkingSpaceTabIds],
  )
  const keptTabRoutes = (activeWorkspaceTabId ? keptRouteByTabId[activeWorkspaceTabId] : undefined) ?? NO_KEPT_ROUTES

  // Route-driven side effect: keep persistentRouteMounts sticky-on, append the
  // current tab to whichever route's persistent-surface list, and record the
  // place in a tab that stays loaded.
  useEffect(() => {
    dispatch({
      type: 'mergeMounts',
      flags: {
        newThought: isNewThoughtRoute,
        thinkingSpace: isThinkingSpaceRoute,
      },
    })
    if (!activeWorkspaceTabId) return
    const normalizedCurrentRoute = normalizeTabRoute(currentRoute)
    const pending = pendingWorkspaceTabNavigationRef.current
    const activeTabRoutePending = pending?.tabId === activeWorkspaceTabId
      && pending.route !== normalizedCurrentRoute

    if (isThinkingSpaceRoute) {
      dispatch({
        type: 'recordThinkingSpaceSurface',
        tabId: activeWorkspaceTabId,
        activeThinkingSpaceTabId: activeWorkspaceTabId,
      })
    }
    if (activeKeptTab) {
      if (activeTabRoutePending) return
      dispatch({ type: 'recordKeptRoute', tabId: activeWorkspaceTabId, address: activeKeptTab, route: normalizedCurrentRoute })
    }
  }, [activeKeptTab, activeWorkspaceTabId, currentRoute, isNewThoughtRoute, isThinkingSpaceRoute])

  useEffect(() => onFileMovedBlock((from, to) => dispatch({ type: 'followMovedFile', from, to })), [])

  // Fallback-tab + reactivate-on-vanished-active effect.
  useEffect(() => {
    if (workspaceTabs.length === 0) {
      const fallbackTab: AppWorkspaceTab = {
        id: createWorkspaceTabId(),
        route: normalizeTabRoute(currentRoute),
      }
      dispatch({ type: 'setTabs', tabs: [fallbackTab] })
      dispatch({ type: 'setActiveTab', tabId: fallbackTab.id })
      return
    }
    if (activeWorkspaceTabId && workspaceTabs.some(t => t.id === activeWorkspaceTabId)) return
    const matchingRouteTab = workspaceTabs.find(t => t.route === normalizeTabRoute(currentRoute))
    dispatch({ type: 'setActiveTab', tabId: (matchingRouteTab ?? workspaceTabs[0]).id })
  }, [activeWorkspaceTabId, currentRoute, workspaceTabs])

  // Prune persistent slices to current tab set.
  useEffect(() => {
    const tabIds = new Set(workspaceTabs.map(t => t.id))
    dispatch({
      type: 'pruneToTabs',
      tabIds,
      activeThinkingSpaceTabId: isThinkingSpaceRoute ? activeWorkspaceTabId : null,
    })
  }, [activeWorkspaceTabId, isThinkingSpaceRoute, workspaceTabs])

  // Sync active tab's route + label whenever currentRoute settles.
  useEffect(() => {
    if (!activeWorkspaceTabId) return
    const pending = pendingWorkspaceTabNavigationRef.current
    dispatch({
      type: 'syncActiveTabRoute',
      tabId: activeWorkspaceTabId,
      normalizedCurrentRoute: normalizeTabRoute(currentRoute),
      derivedLabel: derivedActiveWorkspaceTabLabel,
      pendingTabId: pending?.tabId ?? null,
      pendingRoute: pending?.route ?? null,
    })
  }, [activeWorkspaceTabId, currentRoute, derivedActiveWorkspaceTabLabel])

  const { tabSwitchPerfRef, openPlaceInTab, goBackTo, handleCreateWorkspaceTab, handleSelectWorkspaceTab, handleCloseWorkspaceTab } = useWorkspaceTabNavigationBlock({
    workspaceTabs, activeWorkspaceTabId, currentRoute, dispatch, pendingRef: pendingWorkspaceTabNavigationRef,
  })
  useWorkspaceTabsStorageBlock(windowContext, workspaceTabs, activeWorkspaceTabId)

  const syncActiveWorkspaceTabLabel = useCallback((labelPathname: string, nextLabel: string) => {
    if (parseTabRoute(currentRouteRef.current).pathname !== labelPathname) return
    const tabId = activeWorkspaceTabIdRef.current
    if (!tabId) return
    dispatch({ type: 'setTabLabel', tabId, label: nextLabel })
  }, [])

  return {
    workspaceTabs,
    activeWorkspaceTabId,
    activeWorkspaceTab,
    persistentThinkingSpaceTabIds,
    persistentRouteMounts,
    mountedTabIdSet,

    isNewThoughtRoute,
    isThinkingSpaceRoute,
    usesPersistentRouteSurface,

    activeThinkingSpaceTabIds,
    keptTabRoutes,

    activeWorkspaceTabDisplayRoute,
    derivedActiveWorkspaceTabLabel,
    activeWorkspaceTabLabel,

    pendingWorkspaceTabNavigationRef,
    activeWorkspaceTabIdRef,
    tabSwitchPerfRef,

    openPlaceInTab, goBackTo, handleCreateWorkspaceTab,
    handleSelectWorkspaceTab,
    handleCloseWorkspaceTab,
    syncActiveWorkspaceTabLabel,
  }
}
