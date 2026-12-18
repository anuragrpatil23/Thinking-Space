import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { thinkingSpaceGoogleWorkspaceChromeBlock, type ThinkingSpaceGoogleWorkspaceChromeStateBlock } from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'
import { organizerSidebarChromeBlock, type OrganizerSidebarChromeStateBlock } from '@/services/lego_blocks/units/organizerSidebarChromeBlock'
import { webullSidebarChromeBlock, type WebullSidebarChromeStateBlock } from '@/personal_extension/services/lego_blocks/units/webullSidebarChromeBlock'
import { siResearchSidebarChromeBlock, type SiResearchSidebarChromeStateBlock } from '@/personal_extension/services/lego_blocks/units/siResearchSidebarChromeBlock'
import { workspaceTabSidebarChromeBlock, type WorkspaceTabSidebarChromeStateBlock } from '@/services/lego_blocks/units/workspaceTabSidebarChromeBlock'
import { toolsSidebarChromeBlock, type ToolsSidebarChromeStateBlock } from '@/services/lego_blocks/units/toolsSidebarChromeBlock'
import { readingSidebarChromeBlock, type ReadingSidebarChromeStateBlock } from '@/services/lego_blocks/units/readingSidebarChromeBlock'
import { settingsSidebarChromeBlock, type SettingsSidebarChromeStateBlock } from '@/services/lego_blocks/units/settingsSidebarChromeBlock'
import { SidebarChromeButtonConfig, SyncPanelAnchor } from '@/components/lego_blocks/units/appShellPartsBlock'

/**
 * How the top bar lays itself out, moved out of App.tsx unchanged (2026-12-18): which side-panel
 * and header buttons each tab gets and where, the measured widths that keep it balanced, and
 * where the Sync panel opens (and when it closes on a click away).
 */
export function useTopBarLayoutBlock({
  iPhoneMode,
  isMacDesktopSurface,
  isMacPlatform,
  needsVaultSetup,
  organizerSidebarChromeState,
  phoneMode,
  readingSidebarChromeState,
  setSyncPanelOpen,
  settingsSidebarChromeState,
  showCapacitorTopChromeMenu,
  showGoogleWorkspaceChromeControls,
  showLeftAlignedGoogleWorkspaceChromeControls,
  showOrganizerSidebarChromeControl,
  showReadingSidebarChromeControl,
  showSettingsSidebarChromeControl,
  showSiResearchSidebarChromeControl,
  showToolsSidebarChromeControl,
  showWebullSidebarChromeControl,
  showWorkspaceTabSidebarChromeControl,
  siResearchSidebarChromeState,
  syncPanelOpen,
  thinkingSpaceGoogleWorkspaceChromeState,
  toolsSidebarChromeState,
  useNativeTopChrome,
  webullSidebarChromeState,
  workspaceTabSidebarChromeState,
}: {
  iPhoneMode: boolean
  isMacDesktopSurface: boolean
  isMacPlatform: boolean
  needsVaultSetup: boolean
  organizerSidebarChromeState: OrganizerSidebarChromeStateBlock
  phoneMode: boolean
  readingSidebarChromeState: ReadingSidebarChromeStateBlock
  setSyncPanelOpen: Dispatch<SetStateAction<boolean>>
  settingsSidebarChromeState: SettingsSidebarChromeStateBlock
  showCapacitorTopChromeMenu: boolean
  showGoogleWorkspaceChromeControls: boolean
  showLeftAlignedGoogleWorkspaceChromeControls: boolean
  showOrganizerSidebarChromeControl: boolean
  showReadingSidebarChromeControl: boolean
  showSettingsSidebarChromeControl: boolean
  showSiResearchSidebarChromeControl: boolean
  showToolsSidebarChromeControl: boolean
  showWebullSidebarChromeControl: boolean
  showWorkspaceTabSidebarChromeControl: boolean
  siResearchSidebarChromeState: SiResearchSidebarChromeStateBlock
  syncPanelOpen: boolean
  thinkingSpaceGoogleWorkspaceChromeState: ThinkingSpaceGoogleWorkspaceChromeStateBlock
  toolsSidebarChromeState: ToolsSidebarChromeStateBlock
  useNativeTopChrome: boolean
  webullSidebarChromeState: WebullSidebarChromeStateBlock
  workspaceTabSidebarChromeState: WorkspaceTabSidebarChromeStateBlock
}) {
  const [syncToolsWidth, setSyncToolsWidth] = useState(96)
  const [topChromeMenuWidth, setTopChromeMenuWidth] = useState(0)
  const [topChromeLeftContentWidth, setTopChromeLeftContentWidth] = useState(0)
  const topChromeLeftContentRef = useRef<HTMLDivElement | null>(null)
  const [syncPanelAnchor, setSyncPanelAnchor] = useState<SyncPanelAnchor>({ top: 52, right: 12 })
  const syncToolsRef = useRef<HTMLDivElement | null>(null)
  const topChromeMenuRef = useRef<HTMLDivElement | null>(null)
  const syncPanelRef = useRef<HTMLDivElement | null>(null)
  const syncToggleButtonRef = useRef<HTMLButtonElement | null>(null)
  const googleWorkspaceChromeLeftOffsetPx = isMacDesktopSurface ? 88 : 8

  const sidebarChromeButtons: SidebarChromeButtonConfig[] = ([
    {
      id: 'thinking-space-explorer-capacitor',
      show: showCapacitorTopChromeMenu && showGoogleWorkspaceChromeControls,
      block: thinkingSpaceGoogleWorkspaceChromeBlock,
      collapsed: thinkingSpaceGoogleWorkspaceChromeState.explorerCollapsed,
      headerVisible: thinkingSpaceGoogleWorkspaceChromeState.headerVisible,
      showHeaderToggle: thinkingSpaceGoogleWorkspaceChromeState.showHeaderToggle,
      toggleLabels: { show: 'Show explorer', hide: 'Hide explorer' },
      headerToggleLabels: { show: 'Show URL bar', hide: 'Hide URL bar' },
      variant: 'soft',
      position: 'capacitor-menu',
    },
    {
      id: 'thinking-space-explorer-left',
      show: showLeftAlignedGoogleWorkspaceChromeControls,
      block: thinkingSpaceGoogleWorkspaceChromeBlock,
      collapsed: thinkingSpaceGoogleWorkspaceChromeState.explorerCollapsed,
      headerVisible: thinkingSpaceGoogleWorkspaceChromeState.headerVisible,
      showHeaderToggle: thinkingSpaceGoogleWorkspaceChromeState.showHeaderToggle,
      toggleLabels: { show: 'Show explorer', hide: 'Hide explorer' },
      headerToggleLabels: { show: 'Show document header', hide: 'Hide document header' },
      variant: 'soft',
      position: 'left-aligned',
    },
    {
      id: 'organizer',
      show: showOrganizerSidebarChromeControl,
      block: organizerSidebarChromeBlock,
      collapsed: organizerSidebarChromeState.collapsed,
      headerVisible: organizerSidebarChromeState.headerVisible,
      showHeaderToggle: organizerSidebarChromeState.showHeaderToggle,
      toggleLabels: { show: 'Show organizer sidebar', hide: 'Hide organizer sidebar' },
      headerToggleLabels: { show: 'Show document headers', hide: 'Hide document headers' },
    },
    {
      id: 'webull',
      show: showWebullSidebarChromeControl,
      block: webullSidebarChromeBlock,
      collapsed: webullSidebarChromeState.collapsed,
      toggleLabels: { show: 'Show sidebar', hide: 'Hide sidebar' },
    },
    {
      id: 'si-research',
      show: showSiResearchSidebarChromeControl,
      block: siResearchSidebarChromeBlock,
      collapsed: siResearchSidebarChromeState.collapsed,
      toggleLabels: { show: 'Show sidebar', hide: 'Hide sidebar' },
    },
    {
      id: 'workspace-tab',
      show: showWorkspaceTabSidebarChromeControl,
      block: workspaceTabSidebarChromeBlock,
      collapsed: Boolean(workspaceTabSidebarChromeState.collapsed),
      toggleLabels: { show: 'Show sidebar', hide: 'Hide sidebar' },
    },
    {
      id: 'tools',
      show: showToolsSidebarChromeControl,
      block: toolsSidebarChromeBlock,
      collapsed: toolsSidebarChromeState.collapsed,
      toggleLabels: { show: 'Show sidebar', hide: 'Hide sidebar' },
    },
    {
      id: 'reading',
      show: showReadingSidebarChromeControl,
      block: readingSidebarChromeBlock,
      collapsed: Boolean(readingSidebarChromeState.collapsed),
      toggleLabels: { show: 'Show sidebar', hide: 'Hide sidebar' },
    },
    {
      id: 'settings',
      show: showSettingsSidebarChromeControl,
      block: settingsSidebarChromeBlock,
      collapsed: settingsSidebarChromeState.collapsed,
      toggleLabels: { show: 'Show settings sidebar', hide: 'Hide settings sidebar' },
    },
  ] as SidebarChromeButtonConfig[]).map(cfg => ({ position: 'inline', ...cfg }))
  // Cmd/Ctrl + \ toggles whichever sidebar control the current page shows —
  // the shortcut follows the visible button, so it is a no-op where there is none.
  const activeSidebarChromeBlock = sidebarChromeButtons.find(cfg => cfg.show)?.block
  const sidebarToggleShortcutHint = isMacPlatform ? '⌘\\' : 'Ctrl+\\'
  // Cmd/Ctrl + Shift + \ is its sibling: it toggles the header (the eye button)
  // wherever that button is showing, and is a no-op where it is not.
  const activeHeaderChromeBlock = sidebarChromeButtons.find(cfg => cfg.show && cfg.showHeaderToggle && cfg.headerToggleLabels)?.block
  const headerToggleShortcutHint = isMacPlatform ? '⇧⌘\\' : 'Ctrl+Shift+\\'
  const inlineSidebarChromeButtons = sidebarChromeButtons.filter(cfg => cfg.position === 'inline')
  const capacitorMenuSidebarChromeButtons = sidebarChromeButtons.filter(cfg => cfg.position === 'capacitor-menu')
  const leftAlignedSidebarChromeButtons = sidebarChromeButtons.filter(cfg => cfg.position === 'left-aligned')
  // The Back/Forward pair comes first and never moves: it takes the margin that clears the
  // macOS window controls. A page's sidebar toggles appear and go after it, at an ordinary
  // gap. On a phone there is no pair, so a toggle keeps the margin itself.
  const sidebarToggleLeftMarginPx = phoneMode ? googleWorkspaceChromeLeftOffsetPx : 8
  const leftGoogleWorkspaceChromeControlsWidthPx = showLeftAlignedGoogleWorkspaceChromeControls
    ? googleWorkspaceChromeLeftOffsetPx + 76
    : 0
  const topChromeLeftWidth = showCapacitorTopChromeMenu
    ? Math.max(phoneMode ? 42 : 96, topChromeMenuWidth)
    : leftGoogleWorkspaceChromeControlsWidthPx
  const topChromeRightWidth = Math.max(phoneMode ? 86 : 120, syncToolsWidth)
  // The left side's measured content (sidebar toggles + the ‹ › pair) counts too, so the tab strip never slides under it.
  const topChromeBalancedWidth = Math.max(120, topChromeLeftWidth, topChromeRightWidth, topChromeLeftContentWidth + 4)
  const topChromeRightAnchorInset = iPhoneMode ? 4 : 32
  const topChromePaddingLeft = phoneMode ? topChromeLeftWidth : topChromeBalancedWidth
  const topChromePaddingRight = (phoneMode ? topChromeRightWidth : topChromeBalancedWidth) + topChromeRightAnchorInset
  const updateSyncPanelAnchor = useCallback(() => {
    const trigger = syncToggleButtonRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    setSyncPanelAnchor({
      top: Math.round(rect.bottom + 8),
      right: Math.max(10, Math.round(window.innerWidth - rect.right)),
    })
  }, [])

  useEffect(() => {
    const leftNode = topChromeLeftContentRef.current
    if (!leftNode || typeof ResizeObserver === 'undefined') return
    const update = () => setTopChromeLeftContentWidth(Math.ceil(leftNode.getBoundingClientRect().width))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(leftNode)
    return () => observer.disconnect()
  }, [useNativeTopChrome, needsVaultSetup])

  useEffect(() => {
    const syncToolsNode = syncToolsRef.current
    if (!syncToolsNode) return

    const updateSyncToolsWidth = () => {
      setSyncToolsWidth(Math.ceil(syncToolsNode.getBoundingClientRect().width))
    }

    updateSyncToolsWidth()

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateSyncToolsWidth())
      observer.observe(syncToolsNode)
      return () => observer.disconnect()
    }

    window.addEventListener('resize', updateSyncToolsWidth)
    return () => window.removeEventListener('resize', updateSyncToolsWidth)
  }, [])

  useEffect(() => {
    if (!showCapacitorTopChromeMenu) {
      setTopChromeMenuWidth(0)
      return
    }

    const menuNode = topChromeMenuRef.current
    if (!menuNode) return

    const updateMenuWidth = () => {
      setTopChromeMenuWidth(Math.ceil(menuNode.getBoundingClientRect().width))
    }

    updateMenuWidth()

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateMenuWidth())
      observer.observe(menuNode)
      return () => observer.disconnect()
    }

    window.addEventListener('resize', updateMenuWidth)
    return () => window.removeEventListener('resize', updateMenuWidth)
  }, [showCapacitorTopChromeMenu])
  useEffect(() => {
    if (!syncPanelOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (syncToolsRef.current?.contains(target)) return
      if (syncPanelRef.current?.contains(target)) return
      setSyncPanelOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    return () => window.removeEventListener('mousedown', onPointerDown)
  }, [setSyncPanelOpen, syncPanelOpen])

  useEffect(() => {
    if (!syncPanelOpen) return
    updateSyncPanelAnchor()
    const reposition = () => updateSyncPanelAnchor()
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    return () => {
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
    }
  }, [syncPanelOpen, updateSyncPanelAnchor])

  return { topChromeLeftContentRef, syncPanelAnchor, syncToolsRef, topChromeMenuRef, syncPanelRef, syncToggleButtonRef, googleWorkspaceChromeLeftOffsetPx, activeSidebarChromeBlock, sidebarToggleShortcutHint, activeHeaderChromeBlock, headerToggleShortcutHint, inlineSidebarChromeButtons, capacitorMenuSidebarChromeButtons, leftAlignedSidebarChromeButtons, sidebarToggleLeftMarginPx, topChromeLeftWidth, topChromeRightWidth, topChromeBalancedWidth, topChromeRightAnchorInset, topChromePaddingLeft, topChromePaddingRight, updateSyncPanelAnchor }
}
