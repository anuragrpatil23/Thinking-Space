// The state of the app shell's tab strip and of what each tab keeps loaded, and every change to it.
//
// One reducer owns every slice that participates in coupled transitions
// (close-tab must reposition activeId AND prune persistent slices).
import {
  type AppWorkspaceTab,
  appendPersistentSurfaceTabId,
  applyPersistentSurfaceBudget,
  createWorkspaceTabId,
  normalizeTabRoute,
  parseTabRoute,
  readScopedAppShellActiveTabIdBlock,
  readScopedAppShellTabsBlock,
  sameTabIdSequence,
} from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import type { WindowContextBlock } from '@/services/lego_blocks/units/windowContextBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { currentAddressBlock } from '@/services/lego_blocks/units/movedAddressesBlock'
import { personalTabRouteBlock } from './personalTabManifestBlock'
import { PERSONAL_TABS_BLOCK } from './personalTabsBlock'

const MAX_HIDDEN_PERSISTENT_THINKING_SPACE_SURFACES = 2

export interface WorkspaceTabsPersistentMounts {
  newThought: boolean
  thinkingSpace: boolean
}

export interface WorkspaceTabsState {
  workspaceTabs: AppWorkspaceTab[]
  activeWorkspaceTabId: string
  persistentThinkingSpaceTabIds: string[]
  /** Where each app tab last was in each personal tab that stays loaded: `{ [app tab id]: { '/tab/f9': '/tab/f9?…' } }`. */
  keptRouteByTabId: Record<string, Record<string, string>>
  persistentRouteMounts: WorkspaceTabsPersistentMounts
}

export type WorkspaceTabsAction =
  | { type: 'setTabs'; tabs: AppWorkspaceTab[] }
  | { type: 'appendTab'; tab: AppWorkspaceTab }
  | { type: 'removeTab'; tabId: string }
  | { type: 'setActiveTab'; tabId: string }
  | {
      type: 'syncActiveTabRoute'
      tabId: string
      normalizedCurrentRoute: string
      derivedLabel: string
      pendingTabId: string | null
      pendingRoute: string | null
    }
  | { type: 'setTabLabel'; tabId: string; label: string }
  /** A file or folder was renamed or moved. The tab in front follows by the window's address. */
  | { type: 'followMovedFile'; from: string; to: string }
  | {
      type: 'recordThinkingSpaceSurface'
      tabId: string
      activeThinkingSpaceTabId: string | null
    }
  | { type: 'recordKeptRoute'; tabId: string; address: string; route: string }
  | {
      type: 'pruneToTabs'
      tabIds: Set<string>
      activeThinkingSpaceTabId: string | null
    }
  | { type: 'mergeMounts'; flags: Partial<WorkspaceTabsPersistentMounts> }

/** The address of a tab with a file or folder open, after that was renamed or moved. */
function routeAfterMove(route: string, from: string, to: string): string {
  const { pathname, search } = parseTabRoute(route)
  if (pathname !== '/thinking-space') return route
  let isMoved = false
  for (const key of ['file', 'notebook', 'ruledNotebook']) {
    const path = search.get(key)
    const next = path && remapPathAfterMoveBlock(path, from, to)
    if (!next || next === path) continue
    search.set(key, next)
    isMoved = true
  }
  return isMoved ? `${pathname}?${search}` : route
}

export function reduceWorkspaceTabsBlock(state: WorkspaceTabsState, action: WorkspaceTabsAction): WorkspaceTabsState {
  switch (action.type) {
    case 'setTabs':
      return state.workspaceTabs === action.tabs ? state : { ...state, workspaceTabs: action.tabs }
    case 'appendTab':
      return {
        ...state,
        workspaceTabs: [...state.workspaceTabs, action.tab],
        activeWorkspaceTabId: action.tab.id,
      }
    case 'removeTab': {
      if (state.workspaceTabs.length <= 1) return state
      const closeIndex = state.workspaceTabs.findIndex(t => t.id === action.tabId)
      if (closeIndex === -1) return state
      const nextTabs = state.workspaceTabs.filter(t => t.id !== action.tabId)
      if (action.tabId !== state.activeWorkspaceTabId) {
        return { ...state, workspaceTabs: nextTabs }
      }
      const nextActive = nextTabs[Math.max(0, closeIndex - 1)] ?? nextTabs[0]
      if (!nextActive) return { ...state, workspaceTabs: nextTabs }
      return {
        ...state,
        workspaceTabs: nextTabs,
        activeWorkspaceTabId: nextActive.id,
      }
    }
    case 'setActiveTab':
      return state.activeWorkspaceTabId === action.tabId
        ? state
        : { ...state, activeWorkspaceTabId: action.tabId }
    case 'syncActiveTabRoute': {
      const index = state.workspaceTabs.findIndex(t => t.id === action.tabId)
      if (index === -1) return state
      if (action.pendingTabId !== null) {
        if (action.tabId !== action.pendingTabId) return state
        if (action.normalizedCurrentRoute !== action.pendingRoute) return state
      }
      const current = state.workspaceTabs[index]
      const nextLabel = action.derivedLabel
      if (current.route === action.normalizedCurrentRoute && current.label === nextLabel) return state
      const nextTabs = state.workspaceTabs.slice()
      nextTabs[index] = { ...current, route: action.normalizedCurrentRoute, label: nextLabel }
      return { ...state, workspaceTabs: nextTabs }
    }
    case 'setTabLabel': {
      const index = state.workspaceTabs.findIndex(t => t.id === action.tabId)
      if (index === -1) return state
      if (state.workspaceTabs[index].label === action.label) return state
      const nextTabs = state.workspaceTabs.slice()
      nextTabs[index] = { ...nextTabs[index], label: action.label }
      return { ...state, workspaceTabs: nextTabs }
    }
    case 'followMovedFile': {
      const nextTabs = state.workspaceTabs.map((tab) => {
        if (tab.id === state.activeWorkspaceTabId) return tab
        const route = routeAfterMove(tab.route, action.from, action.to)
        // Its label had the old name; without one it is made from the address.
        return route === tab.route ? tab : { id: tab.id, route }
      })
      return nextTabs.every((tab, at) => tab === state.workspaceTabs[at]) ? state : { ...state, workspaceTabs: nextTabs }
    }
    case 'recordThinkingSpaceSurface': {
      const next = appendPersistentSurfaceTabId(
        state.persistentThinkingSpaceTabIds,
        action.tabId,
        MAX_HIDDEN_PERSISTENT_THINKING_SPACE_SURFACES,
        action.activeThinkingSpaceTabId,
      )
      return sameTabIdSequence(next, state.persistentThinkingSpaceTabIds)
        ? state
        : { ...state, persistentThinkingSpaceTabIds: next }
    }
    case 'recordKeptRoute': {
      const prev = state.keptRouteByTabId
      if (prev[action.tabId]?.[action.address] === action.route) return state
      return {
        ...state,
        keptRouteByTabId: { ...prev, [action.tabId]: { ...prev[action.tabId], [action.address]: action.route } },
      }
    }
    case 'pruneToTabs': {
      const { tabIds, activeThinkingSpaceTabId } = action
      const prunedTs = applyPersistentSurfaceBudget(
        state.persistentThinkingSpaceTabIds.filter(id => tabIds.has(id)),
        MAX_HIDDEN_PERSISTENT_THINKING_SPACE_SURFACES,
        activeThinkingSpaceTabId,
      )
      const keptEntries = Object.entries(state.keptRouteByTabId).filter(([id]) => tabIds.has(id))
      const tsChanged = !sameTabIdSequence(prunedTs, state.persistentThinkingSpaceTabIds)
      const keptChanged = keptEntries.length !== Object.keys(state.keptRouteByTabId).length
      if (!tsChanged && !keptChanged) return state
      return {
        ...state,
        persistentThinkingSpaceTabIds: tsChanged ? prunedTs : state.persistentThinkingSpaceTabIds,
        keptRouteByTabId: keptChanged ? Object.fromEntries(keptEntries) : state.keptRouteByTabId,
      }
    }
    case 'mergeMounts': {
      const cur = state.persistentRouteMounts
      const next: WorkspaceTabsPersistentMounts = {
        newThought: cur.newThought || Boolean(action.flags.newThought),
        thinkingSpace: cur.thinkingSpace || Boolean(action.flags.thinkingSpace),
      }
      if (
        next.newThought === cur.newThought
        && next.thinkingSpace === cur.thinkingSpace
      ) return state
      return { ...state, persistentRouteMounts: next }
    }
    default:
      return state
  }
}

// Tabs kept once opened (`keepMounted`, F9): a workspace tab reopens one where it was left.
const KEPT_TAB_ADDRESSES = new Set(PERSONAL_TABS_BLOCK.filter(tab => tab.keepMounted).map(tab => personalTabRouteBlock(tab.id)))
export const keptTabAddressBlock = (pathname: string): string | null => (KEPT_TAB_ADDRESSES.has(pathname) ? pathname : null)

/** Where a window that was opened at no address goes: to the page of the tab that was in front. Left at Home, that tab
 *  would become Home and its own page be gone. The phone does start on Home, in the Home tab it has. */
export function startNavigationBlock(state: WorkspaceTabsState, initialRoute: string): { tabId: string; route: string } | null {
  if (isCapacitorNative() || normalizeTabRoute(initialRoute) !== '/') return null
  const front = state.workspaceTabs.find(tab => tab.id === state.activeWorkspaceTabId)
  return front && front.route !== '/' ? { tabId: front.id, route: front.route } : null
}

/** The tabs a window opens with: the saved ones, or one at the address it opened on. */
export function openWorkspaceTabsBlock(
  windowContext: WindowContextBlock,
  initialRoute: string,
  initialPathname: string,
): WorkspaceTabsState {
  const savedTabs = readScopedAppShellTabsBlock(windowContext)
    .filter(c => (
      !!c
      && typeof c.id === 'string'
      && typeof c.route === 'string'
      && c.id.trim().length > 0
      && c.route.trim().length > 0
    ))
    .map(c => ({
      id: c.id.trim(),
      route: normalizeTabRoute(currentAddressBlock(c.route)),
      label: typeof c.label === 'string' && c.label.trim().length > 0 ? c.label.trim() : undefined,
    }))
  const workspaceTabs = savedTabs.length > 0
    ? savedTabs
    : [{ id: createWorkspaceTabId(), route: normalizeTabRoute(initialRoute) }]
  const savedActiveId = readScopedAppShellActiveTabIdBlock(windowContext)
  // The phone starts on Home. The tab that is there already comes to the front: the one that was in front would become
  // a second Home, and its own page be gone.
  const startsAt = workspaceTabs.find(tab => tab.route === normalizeTabRoute(initialRoute))
  const activeWorkspaceTabId = isCapacitorNative() && startsAt ? startsAt.id : savedActiveId
  return {
    workspaceTabs,
    activeWorkspaceTabId,
    persistentThinkingSpaceTabIds: applyPersistentSurfaceBudget(
      workspaceTabs.filter(t => parseTabRoute(t.route).pathname === '/thinking-space').map(t => t.id),
      MAX_HIDDEN_PERSISTENT_THINKING_SPACE_SURFACES,
    ),
    keptRouteByTabId: Object.fromEntries(
      workspaceTabs.flatMap(t => {
        const address = keptTabAddressBlock(parseTabRoute(t.route).pathname)
        return address ? [[t.id, { [address]: normalizeTabRoute(t.route) }] as const] : []
      }),
    ),
    persistentRouteMounts: {
      newThought: initialPathname === '/new-thought',
      thinkingSpace: initialPathname === '/thinking-space',
    },
  }
}
