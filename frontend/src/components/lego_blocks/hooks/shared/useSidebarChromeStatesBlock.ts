import { useState } from 'react'
import { useChromeStateEventBlock } from '@/components/lego_blocks/hooks/shared/useChromeStateEventBlock'
import { thinkingSpaceGoogleWorkspaceChromeBlock, type ThinkingSpaceGoogleWorkspaceChromeStateBlock } from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'
import { workspaceTabSidebarChromeBlock, type WorkspaceTabSidebarChromeStateBlock } from '@/services/lego_blocks/units/workspaceTabSidebarChromeBlock'
import { schedulesSidebarChromeBlock, type SchedulesSidebarChromeStateBlock } from '@/services/lego_blocks/units/schedulesSidebarChromeBlock'
import { readingSidebarChromeBlock, type ReadingSidebarChromeStateBlock } from '@/services/lego_blocks/units/readingSidebarChromeBlock'
import { settingsSidebarChromeBlock, type SettingsSidebarChromeStateBlock } from '@/services/lego_blocks/units/settingsSidebarChromeBlock'

/**
 * What each tab says about its side panel and header (shown, collapsed, label), heard from the
 * events the tabs send, for the shell's toggle buttons. Moved out of App.tsx unchanged (2026-12-18).
 */
export function useSidebarChromeStatesBlock() {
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

  return { thinkingSpaceGoogleWorkspaceChromeState, workspaceTabSidebarChromeState, schedulesSidebarChromeState, readingSidebarChromeState, settingsSidebarChromeState }
}
