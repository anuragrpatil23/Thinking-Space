import { useState } from 'react'
import { useChromeStateEventBlock } from '@/components/lego_blocks/hooks/shared/useChromeStateEventBlock'
import { thinkingSpaceGoogleWorkspaceChromeBlock, type ThinkingSpaceGoogleWorkspaceChromeStateBlock } from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'
import { organizerSidebarChromeBlock, type OrganizerSidebarChromeStateBlock } from '@/services/lego_blocks/units/organizerSidebarChromeBlock'
import { webullSidebarChromeBlock, type WebullSidebarChromeStateBlock } from '@/personal_extension/services/lego_blocks/units/webullSidebarChromeBlock'
import { siResearchSidebarChromeBlock, type SiResearchSidebarChromeStateBlock } from '@/personal_extension/services/lego_blocks/units/siResearchSidebarChromeBlock'
import { workspaceTabSidebarChromeBlock, type WorkspaceTabSidebarChromeStateBlock } from '@/services/lego_blocks/units/workspaceTabSidebarChromeBlock'
import { toolsSidebarChromeBlock, type ToolsSidebarChromeStateBlock } from '@/services/lego_blocks/units/toolsSidebarChromeBlock'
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

  const [organizerSidebarChromeState, setOrganizerSidebarChromeState] = useState<OrganizerSidebarChromeStateBlock>({
    enabled: false,
    collapsed: false,
    label: 'Organizer',
    headerVisible: true,
    showHeaderToggle: false,
  })
  const [webullSidebarChromeState, setWebullSidebarChromeState] = useState<WebullSidebarChromeStateBlock>({
    enabled: false,
    collapsed: false,
    label: 'webull',
  })
  const [siResearchSidebarChromeState, setSiResearchSidebarChromeState] = useState<SiResearchSidebarChromeStateBlock>({
    enabled: false,
    collapsed: false,
    label: 'si-research',
  })
  const [workspaceTabSidebarChromeState, setWorkspaceTabSidebarChromeState] = useState<WorkspaceTabSidebarChromeStateBlock>({
    enabled: false,
    collapsed: false,
  })
  const [toolsSidebarChromeState, setToolsSidebarChromeState] = useState<ToolsSidebarChromeStateBlock>({
    enabled: false,
    collapsed: false,
    label: 'Tools',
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

  useChromeStateEventBlock<OrganizerSidebarChromeStateBlock>(
    organizerSidebarChromeBlock.stateEvent,
    (detail) => {
      setOrganizerSidebarChromeState({
        enabled: Boolean(detail.enabled),
        collapsed: Boolean(detail.collapsed),
        label: typeof detail.label === 'string' ? detail.label : 'Organizer',
        headerVisible: detail.headerVisible !== false,
        showHeaderToggle: Boolean(detail.showHeaderToggle),
      })
    },
  )

  useChromeStateEventBlock<WebullSidebarChromeStateBlock>(
    webullSidebarChromeBlock.stateEvent,
    (detail) => {
      setWebullSidebarChromeState({
        enabled: Boolean(detail.enabled),
        collapsed: Boolean(detail.collapsed),
        label: typeof detail.label === 'string' ? detail.label : 'webull',
      })
    },
  )

  useChromeStateEventBlock<SiResearchSidebarChromeStateBlock>(
    siResearchSidebarChromeBlock.stateEvent,
    (detail) => {
      setSiResearchSidebarChromeState({
        enabled: Boolean(detail.enabled),
        collapsed: Boolean(detail.collapsed),
        label: typeof detail.label === 'string' ? detail.label : 'si-research',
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

  useChromeStateEventBlock<ToolsSidebarChromeStateBlock>(
    toolsSidebarChromeBlock.stateEvent,
    (detail) => {
      setToolsSidebarChromeState({
        enabled: Boolean(detail.enabled),
        collapsed: Boolean(detail.collapsed),
        label: typeof detail.label === 'string' ? detail.label : 'Tools',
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

  return { thinkingSpaceGoogleWorkspaceChromeState, organizerSidebarChromeState, webullSidebarChromeState, siResearchSidebarChromeState, workspaceTabSidebarChromeState, toolsSidebarChromeState, readingSidebarChromeState, settingsSidebarChromeState }
}
