import { usePushedPageScrollBlock } from '@/components/lego_blocks/hooks/units/usePlaceScrollBlock'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useIosSidebarSwipeBlock } from '@/components/lego_blocks/hooks/shared/useIosSidebarSwipeBlock'
import { usePageStepsBlock, type PageStepsBlock } from '@/components/lego_blocks/hooks/shared/usePageStepsBlock'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { nativeStackBlock } from '@/services/lego_blocks/units/nativeStepsBlock'
import type { SidebarChromeBlock } from '@/services/lego_blocks/units/sidebarChromeBlock'
import {
  pushNativeWithForwardBlock,
  setNativeNavigationStackBlock,
} from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

// The behaviour of a workspace tab's frame, in one place: whether its sidebar
// is folded (remembered on this device, and driven by the top bar's button and
// the iPad's edge swipe), and the iPhone's list-then-page flow.
//
// It was written inside F9 first and copied into each new tab after it. It is
// the same code here, with the tab's route, top-bar channel and storage key
// passed in. Draw the frame with WorkspaceShellBlock.
//
// A link into a tab's page from elsewhere (Home's feed tile to F9's Feed) adds
// `show=page` (WORKSPACE_SHOW_PAGE_PARAM_BLOCK): on the iPhone the tab then
// pushes to its page instead of showing its list, and Back returns to the list.

export const WORKSPACE_SHOW_PAGE_PARAM_BLOCK = 'show'

export interface WorkspaceShellStateBlock {
  /** iPhone, nothing picked yet: the sidebar is the whole screen. */
  phoneListMode: boolean
  /** iPhone, something picked: the page is the whole screen and Back returns to the list. */
  phoneDetailMode: boolean
  /** Desktop and iPad: the sidebar is folded away. Ignored on the iPhone. */
  collapsed: boolean
  toggleCollapsed: () => void
  /**
   * Wrap every sidebar selection in this. On desktop it just runs the change;
   * on the iPhone it also pushes from the list to the page, natively. For a tab whose open page is
   * not in its address, `undo` leads from a page opened by a link in another one back to that.
   */
  select: (change: () => void, undo?: () => void) => void
  /** For WorkspaceShellBlock: the pages opened one from another on the iPhone. */
  pages?: PageStepsBlock
}

export function useWorkspaceShellBlock({
  route,
  chrome,
  label,
  collapsedStorageKey,
  collapsedStorage = 'device',
  releaseChromeOnUnmount = true,
  hasSidebar: hasList = true,
  phoneSkipsList = false,
  active: activeProp,
  pageWhenAddressHas,
  opensOnPage = false,
}: {
  /** The tab's address, such as `/tab/reading-list`: the root of its iPhone navigation stack. */
  route: string
  /** The top bar's sidebar-button channel for this tab. */
  chrome: SidebarChromeBlock
  /** The tab's name, as the top bar knows it. */
  label: string
  /** Where "the sidebar is folded" is remembered on this device. */
  collapsedStorageKey: string
  /** `device` keeps it across launches; `session` forgets it when the app quits. */
  collapsedStorage?: 'device' | 'session'
  /** A tab that stays mounted while hidden keeps its button state; every other tab gives the button back when it leaves. */
  releaseChromeOnUnmount?: boolean
  /** False for a tab with nothing to put in a sidebar: no top-bar button, and the iPhone goes straight to the page. */
  hasSidebar?: boolean
  /** The list holds one row: the iPhone goes straight to the page. When it gets a second by something done on the page, the page stays and Back leads to the list. */
  phoneSkipsList?: boolean
  /** False while a tab that stays mounted is behind another one: it leaves the top bar's button and the iPad's swipe alone. */
  active?: boolean
  /** On the iPhone, an address that names this (F9's `subtab`) when the tab
   *  first opens shows the page it names, not the list: a cold start on
   *  `/tab/f9?subtab=feed` (F9) is the Feed. Later visits pass `show=page`. */
  pageWhenAddressHas?: string
  /** The same, for a tab that knows by itself that its address names a page (Reading, with two addresses). Read once, as it opens. */
  opensOnPage?: boolean
}): WorkspaceShellStateBlock {
  // A tab kept loaded behind another one (keepMounted) is told so by the shell.
  const inFront = useRouteActivityBlock()
  const active = activeProp ?? inFront
  const { layout } = useUILayoutBlock()
  const isIos = layout.surface === 'capacitor-ios'
  const isIPhoneIosSurface = isIos && layout.mode === 'phone'

  const skipsList = isIPhoneIosSurface && phoneSkipsList
  const hasSidebar = hasList && !skipsList
  const [phonePickedItem, setPhonePickedItem] = useState(false)
  useStaysOnPage(skipsList, setPhonePickedItem)
  const phoneListMode = hasSidebar && isIPhoneIosSurface && !phonePickedItem
  const phoneDetailMode = hasSidebar && isIPhoneIosSurface && phonePickedItem
  usePushedPageScrollBlock(phoneDetailMode, active)
  const { pages, depth, count, back, stepInto } = usePageStepsBlock(isIPhoneIosSurface && !phoneListMode, active)
  useNativeBackHandlerBlock({
    active: phoneDetailMode || depth > 0,
    route,
    steps: () => (phoneDetailMode ? 1 : 0) + count(),
    // The page has said its address itself: `false` leaves it so
    onBack: () => (back() ? false : setPhonePickedItem(false)),
  })
  const select = useCallback((choose: () => void, undo?: () => void) => {
    if (!isIPhoneIosSurface) {
      choose()
      return
    }
    const change = () => {
      choose()
      if (undo && phonePickedItem) stepInto(undo)
    }
    // The phone layout without the native shell (the dev server's iPhone look): no native stack to push.
    if (!isCapacitorNative()) {
      change()
      setPhonePickedItem(true)
      return
    }
    void (async () => {
      try {
        await setNativeNavigationStackBlock(phonePickedItem ? nativeStackBlock(route) : [route])
        await pushNativeWithForwardBlock(route, () => {
          change()
          setPhonePickedItem(true)
        })
      } catch (err) {
        console.warn('[WorkspaceShell] phone push failed, falling back', err)
        change()
        setPhonePickedItem(true)
      }
    })()
  }, [isIPhoneIosSurface, phonePickedItem, route, stepInto])

  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const showPage = searchParams.get(WORKSPACE_SHOW_PAGE_PARAM_BLOCK) === 'page' && location.pathname === route
  useEffect(() => {
    if (!showPage || !active) return
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete(WORKSPACE_SHOW_PAGE_PARAM_BLOCK)
      return next
    }, { replace: true })
    if (hasSidebar && isIPhoneIosSurface && !phonePickedItem) select(() => {})
  }, [showPage, active, hasSidebar, isIPhoneIosSurface, phonePickedItem, select, setSearchParams])
  // Read once, as the tab opens: the address it was opened at
  const [openedOnPage] = useState(() => opensOnPage || (Boolean(pageWhenAddressHas) && location.pathname === route && searchParams.has(pageWhenAddressHas as string) && !showPage))
  const openedOnPageDone = useRef(false)
  useEffect(() => {
    if (!openedOnPage || openedOnPageDone.current || !active || !hasSidebar || !isIPhoneIosSurface) return
    openedOnPageDone.current = true
    select(() => {})
  }, [openedOnPage, active, hasSidebar, isIPhoneIosSurface, select])

  const [collapsed, setCollapsed] = useState(() => readCollapsedBlock(collapsedStorage, collapsedStorageKey))
  useEffect(() => {
    writeCollapsedBlock(collapsedStorage, collapsedStorageKey, collapsed)
  }, [collapsed, collapsedStorage, collapsedStorageKey])

  // On the iPhone the sidebar is a page of its own, so the top bar's button
  // would fold a pane that is not there: it is not offered
  // (docs/contracts/IOS-NATIVE-CHROME.md).
  const buttonEnabled = hasSidebar && !isIPhoneIosSurface
  useEffect(() => {
    if (!active) return
    chrome.dispatchState({ enabled: buttonEnabled, collapsed: buttonEnabled && collapsed, label })
  }, [active, buttonEnabled, chrome, collapsed, label])
  useEffect(() => {
    if (!releaseChromeOnUnmount || !active) return
    return () => chrome.dispatchState({ enabled: false, collapsed: false, label })
  }, [active, chrome, label, releaseChromeOnUnmount])

  useEffect(() => {
    if (!active) return
    const handler = () => setCollapsed(previous => !previous)
    window.addEventListener(chrome.toggleEvent, handler)
    return () => window.removeEventListener(chrome.toggleEvent, handler)
  }, [active, chrome])

  const toggleCollapsed = useCallback(() => setCollapsed(previous => !previous), [])
  useIosSidebarSwipeBlock({
    isIos: isIos && active,
    isOpen: active && hasSidebar && !collapsed,
    keyboardVisible: layout.keyboardVisible,
    onToggle: toggleCollapsed,
  })

  return { phoneListMode, phoneDetailMode, collapsed: collapsed || !hasSidebar, toggleCollapsed, select, pages }
}

/** A list of one row that gets a second: by what was done on the page (a city added), that page stays; as the tab's files come in, its list is shown. */
function useStaysOnPage(skipsList: boolean, setPicked: (picked: boolean) => void) {
  useEffect(() => {
    if (!skipsList) return
    const pressed = () => setPicked(true)
    window.addEventListener('pointerdown', pressed, { capture: true, once: true })
    window.addEventListener('keydown', pressed, { capture: true, once: true })
    return () => {
      window.removeEventListener('pointerdown', pressed, { capture: true })
      window.removeEventListener('keydown', pressed, { capture: true })
    }
  }, [skipsList, setPicked])
}

// `device` is the form every tab used first ('1' / '0' in localStorage);
// `session` is the form useSessionStateBlock writes (JSON in sessionStorage),
// so a tab that moved here keeps what it remembered.
function readCollapsedBlock(storage: 'device' | 'session', key: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (storage === 'device') return window.localStorage.getItem(key) === '1'
    return window.sessionStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

function writeCollapsedBlock(storage: 'device' | 'session', key: string, collapsed: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (storage === 'device') window.localStorage.setItem(key, collapsed ? '1' : '0')
    else window.sessionStorage.setItem(key, JSON.stringify(collapsed))
  } catch { /* storage full or blocked: the fold is simply not remembered */ }
}
