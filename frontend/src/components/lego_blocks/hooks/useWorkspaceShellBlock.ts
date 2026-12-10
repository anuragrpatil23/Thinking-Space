import { useCallback, useEffect, useState } from 'react'
import { useIosSidebarSwipeBlock } from '@/components/lego_blocks/hooks/shared/useIosSidebarSwipeBlock'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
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
   * on the iPhone it also pushes from the list to the page, natively.
   */
  select: (change: () => void) => void
}

export function useWorkspaceShellBlock({
  route,
  chrome,
  label,
  collapsedStorageKey,
  releaseChromeOnUnmount = true,
  hasSidebar = true,
}: {
  /** The tab's address, such as `/tab/reading-list`: the root of its iPhone navigation stack. */
  route: string
  /** The top bar's sidebar-button channel for this tab. */
  chrome: SidebarChromeBlock
  /** The tab's name, as the top bar knows it. */
  label: string
  /** Where "the sidebar is folded" is remembered on this device. */
  collapsedStorageKey: string
  /** A tab that stays mounted while hidden keeps its button state; every other tab gives the button back when it leaves. */
  releaseChromeOnUnmount?: boolean
  /** False for a tab with nothing to put in a sidebar: no top-bar button, and the iPhone goes straight to the page. */
  hasSidebar?: boolean
}): WorkspaceShellStateBlock {
  const { layout } = useUILayoutBlock()
  const isIos = layout.surface === 'capacitor-ios'
  const isIPhoneIosSurface = isIos && layout.mode === 'phone'

  const [phonePickedItem, setPhonePickedItem] = useState(false)
  const phoneListMode = hasSidebar && isIPhoneIosSurface && !phonePickedItem
  const phoneDetailMode = hasSidebar && isIPhoneIosSurface && phonePickedItem
  useNativeBackHandlerBlock({
    active: phoneDetailMode,
    onBack: () => setPhonePickedItem(false),
  })
  const select = useCallback((change: () => void) => {
    if (!(isCapacitorNative() && isIPhoneIosSurface)) {
      change()
      return
    }
    void (async () => {
      try {
        await setNativeNavigationStackBlock([route])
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
  }, [isIPhoneIosSurface, route])

  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem(collapsedStorageKey) === '1'
  })
  useEffect(() => {
    if (typeof window === 'undefined') return
    window.localStorage.setItem(collapsedStorageKey, collapsed ? '1' : '0')
  }, [collapsed, collapsedStorageKey])

  useEffect(() => {
    chrome.dispatchState({ enabled: hasSidebar, collapsed: hasSidebar && collapsed, label })
  }, [chrome, collapsed, hasSidebar, label])
  useEffect(() => {
    if (!releaseChromeOnUnmount) return
    return () => chrome.dispatchState({ enabled: false, collapsed: false, label })
  }, [chrome, label, releaseChromeOnUnmount])

  useEffect(() => {
    const handler = () => setCollapsed(previous => !previous)
    window.addEventListener(chrome.toggleEvent, handler)
    return () => window.removeEventListener(chrome.toggleEvent, handler)
  }, [chrome])

  const toggleCollapsed = useCallback(() => setCollapsed(previous => !previous), [])
  useIosSidebarSwipeBlock({
    isIos,
    isOpen: hasSidebar && !collapsed,
    keyboardVisible: layout.keyboardVisible,
    onToggle: toggleCollapsed,
  })

  return { phoneListMode, phoneDetailMode, collapsed: collapsed || !hasSidebar, toggleCollapsed, select }
}
