import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { useEdgeSwipeOpenBlock } from '@/components/lego_blocks/hooks/shared/useDrawerSwipeBlock'
import { useIosSidebarSwipeBlock } from '@/components/lego_blocks/hooks/shared/useIosSidebarSwipeBlock'
import {
  dispatchThinkingSpaceGoogleWorkspaceChromeStateBlock,
  THINKING_SPACE_GOOGLE_WORKSPACE_TOGGLE_EXPLORER_EVENT_BLOCK,
  THINKING_SPACE_GOOGLE_WORKSPACE_TOGGLE_HEADER_EVENT_BLOCK,
} from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'
import type { UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'

/**
 * Whether the explorer is there: a pane beside the page where there is room,
 * a drawer over it where there is none. The top bar's button and the edge
 * swipe move it, and the document's own header goes and comes with it.
 */
export function useExplorerPaneBlock({ layout, documentOpen }: { layout: UILayoutState; documentOpen: boolean }) {
  const [collapsed, setCollapsed] = useState(false)
  const [drawerWanted, setDrawerWanted] = useState(false)
  const [headerHidden, setHeaderHidden] = useState(false)

  const isIos = layout.surface === 'capacitor-ios'
  const keyboardTakesRoom = isIos && layout.keyboardVisible
  const roomBeside = layout.hasSidebar && !keyboardTakesRoom
  // iOS has the pane whatever the room (an iPad held upright, the iPhone's list screen).
  const iosPane = isIos && !keyboardTakesRoom
  const isPane = roomBeside || iosPane

  useEffect(() => {
    if (roomBeside || layout.keyboardVisible) setDrawerWanted(false)
  }, [roomBeside, layout.keyboardVisible])

  /* Collapsing the nav is a reading posture: the document header goes with it,
     and comes back with the nav. The eye toggle still overrides either way, but
     only until the nav is toggled again — the nav sets the default afresh rather
     than the app remembering a pin the user has long forgotten about. A hidden
     header can be peeked by hovering the top edge (useHeaderPeekBlock). iOS keeps
     its own chrome rules and is left out. Before the paint, or the note moves twice. */
  useLayoutEffect(() => {
    if (!isIos) setHeaderHidden(collapsed)
  }, [collapsed, isIos])

  // The top bar's buttons: what they show, and what pressing them does.
  useEffect(() => {
    dispatchThinkingSpaceGoogleWorkspaceChromeStateBlock({
      enabled: true,
      explorerCollapsed: collapsed,
      headerVisible: isIos || !headerHidden,
      showHeaderToggle: !isIos && documentOpen,
    })
  }, [collapsed, documentOpen, headerHidden, isIos])
  useEffect(() => () => {
    dispatchThinkingSpaceGoogleWorkspaceChromeStateBlock({
      enabled: false,
      explorerCollapsed: false,
      headerVisible: true,
      showHeaderToggle: false,
    })
  }, [])
  useEffect(() => {
    const toggleExplorer = () => (isPane ? setCollapsed : setDrawerWanted)(prev => !prev)
    const toggleHeader = () => setHeaderHidden(prev => !prev)
    window.addEventListener(THINKING_SPACE_GOOGLE_WORKSPACE_TOGGLE_EXPLORER_EVENT_BLOCK, toggleExplorer)
    window.addEventListener(THINKING_SPACE_GOOGLE_WORKSPACE_TOGGLE_HEADER_EVENT_BLOCK, toggleHeader)
    return () => {
      window.removeEventListener(THINKING_SPACE_GOOGLE_WORKSPACE_TOGGLE_EXPLORER_EVENT_BLOCK, toggleExplorer)
      window.removeEventListener(THINKING_SPACE_GOOGLE_WORKSPACE_TOGGLE_HEADER_EVENT_BLOCK, toggleHeader)
    }
  }, [isPane])

  const toggleCollapsed = useCallback(() => setCollapsed(prev => !prev), [])
  useIosSidebarSwipeBlock({
    isIos: iosPane,
    isOpen: !collapsed,
    keyboardVisible: layout.keyboardVisible,
    onToggle: toggleCollapsed,
  })
  useEdgeSwipeOpenBlock(
    !iosPane && !layout.keyboardVisible && (roomBeside ? collapsed : !drawerWanted),
    () => (roomBeside ? setCollapsed(false) : setDrawerWanted(true)),
  )

  const closeDrawer = useCallback(() => setDrawerWanted(false), [])

  return {
    /** The explorer is a pane, shown or folded away; else it is a drawer. */
    isPane,
    paneShown: isPane && !collapsed,
    /** Room for both panes, so the page stands beside the explorer rather than under it. */
    roomBeside,
    drawerShown: !roomBeside && drawerWanted,
    closeDrawer,
    headerHidden,
  }
}
