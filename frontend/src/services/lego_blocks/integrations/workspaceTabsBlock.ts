import { isExcalidrawPathBlock } from '@/services/lego_blocks/units/excalidrawPathBlock'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'
import { feedAddressBlock } from '@/services/lego_blocks/units/feedAddressBlock'
import { HOME_SECTION_PAGES_BLOCK } from '@/services/lego_blocks/units/homeSectionPagesBlock'
import { isExternalDocumentPathBlock } from '@/services/lego_blocks/units/externalDocumentPathBlock'
import {
  STORAGE_KEYS,
  getJsonStorageItem,
  getStorageItem,
} from '@/services/lego_blocks/units/storageKeyBlock'
import type { PathMovedBlock } from '@/services/lego_blocks/units/pathMovedBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import type { WindowContextBlock } from '@/services/lego_blocks/units/windowContextBlock'

export interface AppWorkspaceTab {
  id: string
  route: string
  label?: string
}

export function createWorkspaceTabId(): string {
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

const REMOVED_PAGE_ROUTES_BLOCK = new Set(['/chat', '/ai', '/ai/chat', '/web'])

export function normalizeTabRoute(route: string): string {
  const trimmed = route.trim()
  if (!trimmed) return '/'
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  // The AI Chat and Web pages were removed (2026-12-17); a tab saved on one opens Home.
  const pathOnly = withSlash.split(/[?#]/)[0]
  if (REMOVED_PAGE_ROUTES_BLOCK.has(pathOnly)) return '/'
  return withSlash
}

export function parseTabRoute(route: string): { pathname: string; search: URLSearchParams } {
  try {
    const parsed = new URL(normalizeTabRoute(route), 'https://ltm.local')
    return { pathname: parsed.pathname, search: parsed.searchParams }
  } catch {
    return { pathname: '/', search: new URLSearchParams() }
  }
}

/** What of an address names a file or folder of the vault (useDocumentStageBlock). */
const PATH_PARAMS_BLOCK = ['file', 'notebook', 'ruledNotebook']

/** An address after a file, or a folder above it, was renamed or moved; the same one when it shows nothing of it. */
export function routeAfterMoveBlock(route: string, { from, to }: PathMovedBlock): string {
  const { pathname, search } = parseTabRoute(route)
  if (pathname !== '/thinking-space') return route
  let isMoved = false
  for (const name of PATH_PARAMS_BLOCK) {
    const path = search.get(name)
    const now = path && remapPathAfterMoveBlock(path, from, to)
    if (!now || now === path) continue
    search.set(name, now)
    isMoved = true
  }
  return isMoved ? `${pathname}?${search}` : route
}

export function dedupeTabIds(tabIds: string[]): string[] {
  const next: string[] = []
  for (const tabId of tabIds) {
    if (!next.includes(tabId)) next.push(tabId)
  }
  return next
}

export function sameTabIdSequence(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((tabId, index) => tabId === right[index])
}

export function applyPersistentSurfaceBudget(
  tabIds: string[],
  hiddenLimit: number,
  activeTabId?: string | null,
): string[] {
  const deduped = dedupeTabIds(tabIds)
  if (deduped.length === 0) return deduped

  const normalizedHiddenLimit = Math.max(0, hiddenLimit)
  const requestedActiveTabId = activeTabId?.trim() ? activeTabId : null
  const protectedActiveTabId = requestedActiveTabId && deduped.includes(requestedActiveTabId)
    ? requestedActiveTabId
    : null
  if (!protectedActiveTabId) {
    return deduped.length <= normalizedHiddenLimit
      ? deduped
      : deduped.slice(-normalizedHiddenLimit)
  }

  const hiddenTabIds = deduped.filter((tabId) => tabId !== protectedActiveTabId)
  const keptHiddenTabIds = hiddenTabIds.slice(-normalizedHiddenLimit)
  return [...keptHiddenTabIds, protectedActiveTabId]
}

export function appendPersistentSurfaceTabId(
  tabIds: string[],
  tabId: string,
  hiddenLimit: number,
  activeTabId?: string | null,
): string[] {
  return applyPersistentSurfaceBudget(
    [...tabIds.filter((candidate) => candidate !== tabId), tabId],
    hiddenLimit,
    activeTabId,
  )
}

export function getWindowScopedStorageKey(baseKey: string, sessionId: string): string {
  return `${baseKey}:${sessionId}`
}

export function getWindowScopedAppShellTabsStorageKey(windowContext: WindowContextBlock): string {
  return getWindowScopedStorageKey(STORAGE_KEYS.appShellTabs, windowContext.sessionId)
}

export function getWindowScopedAppShellActiveTabStorageKey(windowContext: WindowContextBlock): string {
  return getWindowScopedStorageKey(STORAGE_KEYS.appShellActiveTabId, windowContext.sessionId)
}

export function getDynamicStorageItemBlock(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function setDynamicStorageItemBlock(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(key, value)
  } catch {
    // Ignore storage write failures in restricted runtimes.
  }
}

export function getDynamicJsonStorageItemBlock<T>(key: string, fallback: T): T {
  const raw = getDynamicStorageItemBlock(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function readScopedAppShellTabsBlock(windowContext: WindowContextBlock): AppWorkspaceTab[] {
  const scopedTabs = getDynamicJsonStorageItemBlock<AppWorkspaceTab[]>(
    getWindowScopedAppShellTabsStorageKey(windowContext),
    [],
  )
  if (scopedTabs.length > 0) return scopedTabs
  if (!windowContext.isMainWindow) return []
  return getJsonStorageItem<AppWorkspaceTab[]>(STORAGE_KEYS.appShellTabs, [])
}

export function readScopedAppShellActiveTabIdBlock(windowContext: WindowContextBlock): string {
  const scopedActiveTabId = getDynamicStorageItemBlock(getWindowScopedAppShellActiveTabStorageKey(windowContext))
  if (scopedActiveTabId) return scopedActiveTabId
  if (!windowContext.isMainWindow) return ''
  return getStorageItem(STORAGE_KEYS.appShellActiveTabId) ?? ''
}

export function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function getTabLabel(route: string, labelByPath: Map<string, string>): string {
  const { pathname, search } = parseTabRoute(route)
  if (pathname === '/thinking-space') {
    const filePath = search.get('file')?.trim()
    if (filePath) {
      const decoded = safeDecodeURIComponent(filePath)
      const name = decoded.split('/').filter(Boolean).pop() || 'File'
      return isExternalDocumentPathBlock(decoded) ? `External · ${name}` : name
    }
  }

  const homeSection = Object.values(HOME_SECTION_PAGES_BLOCK).find(page => page.path === pathname)
  return homeSection?.title ?? labelByPath.get(pathname) ?? 'Thinking Space'
}

/** What a tab card draws an icon for: the page's address, or the kind of the open file. */
export function tabPlaceBlock(route: string): string {
  const { pathname, search } = parseTabRoute(route)
  const file = pathname === '/thinking-space' ? safeDecodeURIComponent(search.get('file')?.trim() ?? '').toLowerCase() : ''
  if (!file) return pathname
  if (isExcalidrawPathBlock(file)) return 'file:drawing'
  const kind = /\.(pdf|epub|png|jpe?g|gif|webp|svg|heic)$/.exec(file)?.[1]
  return !kind ? 'file:note' : kind === 'pdf' || kind === 'epub' ? `file:${kind}` : 'file:image'
}

/** What a tab's card is known by, beside its name. */
export const tabCardBlock = (tab: AppWorkspaceTab) => ({ id: tab.id, place: tabPlaceBlock(tab.route) })

/** A tab saved before 2026-12-25 can still carry "Space · " before its note's name. */
export const ownTabNameBlock = (label: string): string => label.replace(/^Space · /, '')

export function resolvePreferredSameRouteTabLabel(cachedLabel: string | undefined, derivedLabel: string): string {
  // A tab saved before 2026-12-23 can still carry the word every page without a name had.
  return cachedLabel === 'Workspace' ? derivedLabel : ownTabNameBlock(cachedLabel?.trim() ?? '') || derivedLabel
}

/**
 * The name of the place a route shows, for the iPhone's one tab pill, which names what is on
 * screen rather than the tab: the Feed even when a tab shows it inside its own page
 * (feedAddressBlock), and a note by its own name.
 */
export function getPlaceLabelBlock(route: string, labelByPath: Map<string, string>, feedAddress: string = feedAddressBlock()): string {
  const { pathname, search } = parseTabRoute(route)
  const feed = parseTabRoute(feedAddress)
  // `show` (WORKSPACE_SHOW_PAGE_PARAM_BLOCK) only tells the tab to open the page, and is gone from its address at once.
  const feedParams = [...feed.search].filter(([key]) => key !== 'show')
  if (pathname === feed.pathname && feedParams.every(([key, value]) => search.get(key) === value)) return labelByPath.get('/feed') ?? 'Feed'
  const filePath = pathname === '/thinking-space' ? search.get('file')?.trim() : undefined
  if (filePath) {
    const name = safeDecodeURIComponent(filePath).split('/').filter(Boolean).pop() || 'File'
    return shownFileNameBlock(name)
  }
  return getTabLabel(route, labelByPath)
}
