import { useState } from 'react'
import { isPersonalTabRouteBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import type { UILayoutSurface } from '@/services/lego_blocks/units/uiLayoutBlock'
import { useChromeStateEventBlock } from '@/components/lego_blocks/hooks/shared/useChromeStateEventBlock'
import { thinkingSpaceGoogleWorkspaceChromeBlock, type ThinkingSpaceGoogleWorkspaceChromeStateBlock } from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'
import { workspaceTabSidebarChromeBlock, type WorkspaceTabSidebarChromeStateBlock } from '@/services/lego_blocks/units/workspaceTabSidebarChromeBlock'
import { schedulesSidebarChromeBlock, type SchedulesSidebarChromeStateBlock } from '@/services/lego_blocks/units/schedulesSidebarChromeBlock'
import { readingSidebarChromeBlock, type ReadingSidebarChromeStateBlock } from '@/services/lego_blocks/units/readingSidebarChromeBlock'
import { settingsSidebarChromeBlock, type SettingsSidebarChromeStateBlock } from '@/services/lego_blocks/units/settingsSidebarChromeBlock'

/**
 * What each tab says about its side panel and header (shown, collapsed, label), heard from the
 * events the tabs send, and which of the shell's toggle buttons the page at `pathname` has.
 */
export function useSidebarChromeStatesBlock({ pathname, surface }: { pathname: string; surface: UILayoutSurface }) {
  const [thinkingSpaceGoogleWorkspaceChromeState, setThinkingSpaceGoogleWorkspaceChromeState] = useState<ThinkingSpaceGoogleWorkspaceChromeStateBlock>({
    enabled: false,
    explorerCollapsed: false,
    headerVisible: true,
    showHeaderToggle: false,
  })

  const [workspaceTabSidebarChromeState, setWorkspaceTabSidebarChromeState] = useState<WorkspaceTabSidebarChromeStateBlock>({
    enabled: false,
    collapsed: false,
  })
  const [schedulesSidebarChromeState, setSchedulesSidebarChromeState] = useState<SchedulesSidebarChromeStateBlock>({
    enabled: false,
    collapsed: false,
    label: 'Schedules',
  })
  const [readingSidebarChromeState, setReadingSidebarChromeState] = useState<ReadingSidebarChromeStateBlock>({
    enabled: false,
    collapsed: false,
    label: 'Reading',
  })
  const [settingsSidebarChromeState, setSettingsSidebarChromeState] = useState<SettingsSidebarChromeStateBlock>({
    enabled: false,
    collapsed: false,
    label: 'Settings',
  })

  useChromeStateEventBlock<ThinkingSpaceGoogleWorkspaceChromeStateBlock>(
    thinkingSpaceGoogleWorkspaceChromeBlock.stateEvent,
    (detail) => {
      setThinkingSpaceGoogleWorkspaceChromeState({
        enabled: Boolean(detail.enabled),
        explorerCollapsed: Boolean(detail.explorerCollapsed),
        headerVisible: Boolean(detail.headerVisible),
        showHeaderToggle: Boolean(detail.showHeaderToggle),
      })
    },
  )

  useChromeStateEventBlock<WorkspaceTabSidebarChromeStateBlock>(
    workspaceTabSidebarChromeBlock.stateEvent,
    (detail) => {
      setWorkspaceTabSidebarChromeState({
        enabled: Boolean(detail.enabled),
        collapsed: Boolean(detail.collapsed),
      })
    },
  )

  useChromeStateEventBlock<ReadingSidebarChromeStateBlock>(
    readingSidebarChromeBlock.stateEvent,
    (detail) => {
      setReadingSidebarChromeState({
        enabled: Boolean(detail.enabled),
        collapsed: Boolean(detail.collapsed),
        label: typeof detail.label === 'string' ? detail.label : 'Reading',
      })
    },
  )

  useChromeStateEventBlock<SchedulesSidebarChromeStateBlock>(
    schedulesSidebarChromeBlock.stateEvent,
    (detail) => {
      setSchedulesSidebarChromeState({
        enabled: Boolean(detail.enabled),
        collapsed: Boolean(detail.collapsed),
        label: typeof detail.label === 'string' ? detail.label : 'Schedules',
      })
    },
  )

  useChromeStateEventBlock<SettingsSidebarChromeStateBlock>(
    settingsSidebarChromeBlock.stateEvent,
    (detail) => {
      setSettingsSidebarChromeState({
        enabled: Boolean(detail.enabled),
        collapsed: Boolean(detail.collapsed),
        label: typeof detail.label === 'string' ? detail.label : 'Settings',
      })
    },
  )

  const showGoogleWorkspaceChromeControls = pathname === '/thinking-space'
    && thinkingSpaceGoogleWorkspaceChromeState.enabled
  const showWorkspaceTabSidebarChromeControl = isPersonalTabRouteBlock(pathname) && workspaceTabSidebarChromeState.enabled
  const showSchedulesSidebarChromeControl = schedulesSidebarChromeState.enabled
    && (pathname === '/ai/schedules' || pathname.startsWith('/ai/schedules/'))
  const showSettingsSidebarChromeControl = pathname === '/settings' && settingsSidebarChromeState.enabled
  // Reading and AI Textbooks share one side menu, so they share its button.
  const showReadingSidebarChromeControl = readingSidebarChromeState.enabled && (pathname === '/reading' || pathname === '/textbooks')
  // On Capacitor, each of these tabs owns its own edge-swipe gesture.
  // Suppress the global nav-drawer swipe so they don't conflict.
  const tabOwnsSidebarSwipe = showGoogleWorkspaceChromeControls
    || showWorkspaceTabSidebarChromeControl
    || showSchedulesSidebarChromeControl
    || showSettingsSidebarChromeControl
  // Keep the explorer collapse button in the same left-cluster position as every
  // other surface's chrome button (was previously right-aligned off Electron
  // desktop, which made it jump position on web/PWA). Capacitor still uses its
  // own top-chrome menu variant.
  const showLeftAlignedGoogleWorkspaceChromeControls = showGoogleWorkspaceChromeControls
    && surface !== 'capacitor-ios'
    && surface !== 'capacitor-android'
  const showThinkingSpaceHeaderToggle = showGoogleWorkspaceChromeControls
    && thinkingSpaceGoogleWorkspaceChromeState.showHeaderToggle

  return { thinkingSpaceGoogleWorkspaceChromeState, workspaceTabSidebarChromeState, schedulesSidebarChromeState, readingSidebarChromeState, settingsSidebarChromeState, showGoogleWorkspaceChromeControls, showWorkspaceTabSidebarChromeControl, showSchedulesSidebarChromeControl, showSettingsSidebarChromeControl, showReadingSidebarChromeControl, tabOwnsSidebarSwipe, showLeftAlignedGoogleWorkspaceChromeControls, showThinkingSpaceHeaderToggle }
}
