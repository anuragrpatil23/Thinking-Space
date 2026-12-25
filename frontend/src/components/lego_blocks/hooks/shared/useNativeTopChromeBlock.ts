import { useEffect, useRef } from 'react'
import type { PluginListenerHandle } from '@capacitor/core'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import type {
  NativeTopChromeTabBridgeItem,
  TopChromeEventPayload,
  TopChromeStateBlock,
} from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'
import {
  addTopChromeListenerBlock,
  hideTopChromeBlock,
  setTopChromeStateBlock,
  showTopChromeBlock,
} from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

interface UseNativeTopChromeOptions extends TopChromeStateBlock {
  enabled: boolean
  tabs: NativeTopChromeTabBridgeItem[]
  onMenuTap: () => void
  onNavItemTap: (navItemId: string) => void
  onSearchTap: () => void
  onRefreshTap: () => void
  onSidebarToggleTap: () => void
  onCreateTap: () => void
  onNewTabTap: () => void
  onExpandBottomTap: () => void
  onSelectTab: (tabId: string) => void
  onCloseTab: (tabId: string) => void
}

interface NativeTopChromeCallbackRegistry {
  onMenuTap: () => void
  onNavItemTap: (navItemId: string) => void
  onSearchTap: () => void
  onRefreshTap: () => void
  onSidebarToggleTap: () => void
  onCreateTap: () => void
  onNewTabTap: () => void
  onExpandBottomTap: () => void
  onSelectTab: (tabId: string) => void
  onCloseTab: (tabId: string) => void
}

function resolveTabId(payload: TopChromeEventPayload): string | null {
  return typeof payload.tabId === 'string' && payload.tabId.trim().length > 0
    ? payload.tabId
    : null
}

function resolveNavItemId(payload: TopChromeEventPayload): string | null {
  return typeof payload.navItemId === 'string' && payload.navItemId.trim().length > 0
    ? payload.navItemId
    : null
}

export function useNativeTopChromeBlock({
  enabled,
  onMenuTap,
  onNavItemTap,
  onSearchTap,
  onRefreshTap,
  onSidebarToggleTap,
  onCreateTap,
  onNewTabTap,
  onExpandBottomTap,
  onSelectTab,
  onCloseTab,
  title,
  visible,
  activeNavItemId,
  topBarCollapsed,
  topBarDark,
  topScrimHidden,
  topScrimColor,
  pageLook,
  bottomBarCollapsed,
  showSearch,
  canToggleSidebar,
  sidebarToggleActive,
  sidebarToggleLabel,
  tabs,
  bottomBarHidden,
  canRefresh,
  syncActive,
  syncCompleted,
  syncTotal,
  optionalNavItemIds,
  personalTabs,
}: UseNativeTopChromeOptions): void {
  const callbackRegistryRef = useRef<NativeTopChromeCallbackRegistry>({
    onMenuTap,
    onNavItemTap,
    onSearchTap,
    onRefreshTap,
    onSidebarToggleTap,
    onCreateTap,
    onNewTabTap,
    onExpandBottomTap,
    onSelectTab,
    onCloseTab,
  })

  useEffect(() => {
    callbackRegistryRef.current = {
      onMenuTap,
      onNavItemTap,
      onSearchTap,
      onRefreshTap,
      onSidebarToggleTap,
      onCreateTap,
      onNewTabTap,
      onExpandBottomTap,
      onSelectTab,
      onCloseTab,
    }
  })

  // Serialize tabs to a stable string so the dependency array uses a primitive
  // instead of an object reference that changes every render.
  const tabsJson = JSON.stringify(tabs)
  const personalTabsJson = JSON.stringify(personalTabs)

  useEffect(() => {
    if (!enabled || !isCapacitorNative()) return

    void showTopChromeBlock().catch((error: unknown) => {
      console.warn('[useNativeTopChromeBlock] Failed to show native top chrome:', error)
    })

    void setTopChromeStateBlock({
      title,
      visible: visible ?? true,
      activeNavItemId,
      topBarCollapsed,
      topBarDark,
      topScrimHidden,
      topScrimColor,
      pageLook,
      bottomBarCollapsed,
      showSearch,
      canToggleSidebar,
      sidebarToggleActive,
      sidebarToggleLabel,
      tabs,
      bottomBarHidden,
      canRefresh,
      syncActive,
      syncCompleted,
      syncTotal,
      optionalNavItemIds,
      personalTabs,
    }).catch((error: unknown) => {
      console.warn('[useNativeTopChromeBlock] Failed to push native chrome state:', error)
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tabsJson and personalTabsJson are stable serializations of the lists
  }, [
    enabled, title, visible, activeNavItemId, topBarCollapsed, topBarDark, topScrimHidden, topScrimColor, pageLook, bottomBarCollapsed,
    showSearch, 
    canToggleSidebar, sidebarToggleActive, sidebarToggleLabel,
    tabsJson,
    bottomBarHidden, canRefresh, syncActive, syncCompleted, syncTotal, 
    optionalNavItemIds, personalTabsJson,
  ])

  useEffect(() => {
    if (!enabled || !isCapacitorNative()) return

    let mounted = true
    const handles: PluginListenerHandle[] = []

    const attachListeners = async () => {
      try {
        const nextHandles = await Promise.all([
          addTopChromeListenerBlock('topChromeMenuTap', () => callbackRegistryRef.current.onMenuTap()),
          addTopChromeListenerBlock('topChromeNavItemTap', (payload) => {
            const navItemId = resolveNavItemId(payload)
            if (navItemId) callbackRegistryRef.current.onNavItemTap(navItemId)
          }),
          addTopChromeListenerBlock('topChromeSearchTap', () => callbackRegistryRef.current.onSearchTap()),
          addTopChromeListenerBlock('topChromeRefreshTap', () => callbackRegistryRef.current.onRefreshTap()),
          addTopChromeListenerBlock('topChromeSidebarToggleTap', () => callbackRegistryRef.current.onSidebarToggleTap()),
          addTopChromeListenerBlock('topChromeCreateTap', () => callbackRegistryRef.current.onCreateTap()),
          addTopChromeListenerBlock('topChromeNewTabTap', () => callbackRegistryRef.current.onNewTabTap()),
          addTopChromeListenerBlock('topChromeExpandBottomTap', () => callbackRegistryRef.current.onExpandBottomTap()),
          addTopChromeListenerBlock('topChromeSelectTab', (payload) => {
            const tabId = resolveTabId(payload)
            if (tabId) callbackRegistryRef.current.onSelectTab(tabId)
          }),
          addTopChromeListenerBlock('topChromeCloseTab', (payload) => {
            const tabId = resolveTabId(payload)
            if (tabId) callbackRegistryRef.current.onCloseTab(tabId)
          }),
        ])

        if (!mounted) {
          nextHandles.forEach((handle) => {
            void handle.remove()
          })
          return
        }

        handles.push(...nextHandles)
      } catch (error) {
        console.warn('[useNativeTopChromeBlock] Failed to attach native chrome listeners:', error)
      }
    }

    void attachListeners()

    return () => {
      mounted = false
      handles.forEach((handle) => {
        void handle.remove()
      })
      void hideTopChromeBlock().catch(() => {})
    }
  }, [enabled])
}
