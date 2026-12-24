import { useEffect, useMemo, useRef } from 'react'
import {
  type AppWorkspaceTab,
  getWindowScopedAppShellActiveTabStorageKey,
  getWindowScopedAppShellTabsStorageKey,
  setDynamicStorageItemBlock,
} from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import type { WindowContextBlock } from '@/services/lego_blocks/units/windowContextBlock'

/** Saves a window's tabs, and which is in front, a moment after they change, and at once when the window goes away. */
export function useWorkspaceTabsStorageBlock(
  windowContext: WindowContextBlock,
  workspaceTabs: AppWorkspaceTab[],
  activeWorkspaceTabId: string,
): void {
  const appShellTabsStorageKey = useMemo(
    () => getWindowScopedAppShellTabsStorageKey(windowContext),
    [windowContext],
  )
  const appShellActiveTabStorageKey = useMemo(
    () => getWindowScopedAppShellActiveTabStorageKey(windowContext),
    [windowContext],
  )

  // Debounced persistence: tabs.
  const tabsPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (tabsPersistTimerRef.current) clearTimeout(tabsPersistTimerRef.current)
    tabsPersistTimerRef.current = setTimeout(() => {
      tabsPersistTimerRef.current = null
      setDynamicStorageItemBlock(appShellTabsStorageKey, JSON.stringify(workspaceTabs))
    }, 500)
    return () => { if (tabsPersistTimerRef.current) clearTimeout(tabsPersistTimerRef.current) }
  }, [appShellTabsStorageKey, workspaceTabs])

  // Debounced persistence: active tab id.
  const activeTabPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!activeWorkspaceTabId) return
    if (activeTabPersistTimerRef.current) clearTimeout(activeTabPersistTimerRef.current)
    activeTabPersistTimerRef.current = setTimeout(() => {
      activeTabPersistTimerRef.current = null
      setDynamicStorageItemBlock(appShellActiveTabStorageKey, activeWorkspaceTabId)
    }, 300)
    return () => { if (activeTabPersistTimerRef.current) clearTimeout(activeTabPersistTimerRef.current) }
  }, [activeWorkspaceTabId, appShellActiveTabStorageKey])

  // Flush debounced writes on pagehide / visibilitychange.
  useEffect(() => {
    const flush = () => {
      if (tabsPersistTimerRef.current) {
        clearTimeout(tabsPersistTimerRef.current)
        tabsPersistTimerRef.current = null
        setDynamicStorageItemBlock(appShellTabsStorageKey, JSON.stringify(workspaceTabs))
      }
      if (activeTabPersistTimerRef.current) {
        clearTimeout(activeTabPersistTimerRef.current)
        activeTabPersistTimerRef.current = null
        if (activeWorkspaceTabId) {
          setDynamicStorageItemBlock(appShellActiveTabStorageKey, activeWorkspaceTabId)
        }
      }
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flush)
    }
  }, [activeWorkspaceTabId, appShellActiveTabStorageKey, appShellTabsStorageKey, workspaceTabs])
}
