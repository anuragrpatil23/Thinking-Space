import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useEdgeSwipeOpenBlock } from '@/components/lego_blocks/hooks/shared/useDrawerSwipeBlock'
import { useIosSidebarSwipeBlock } from '@/components/lego_blocks/hooks/shared/useIosSidebarSwipeBlock'
import {
  dispatchThinkingSpaceGoogleWorkspaceChromeStateBlock,
  THINKING_SPACE_GOOGLE_WORKSPACE_TOGGLE_EXPLORER_EVENT_BLOCK,
  THINKING_SPACE_GOOGLE_WORKSPACE_TOGGLE_HEADER_EVENT_BLOCK,
} from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'
import type { UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'

/**
 * The keyboard is up for the page, and not for the list's own search, a file's new name or a window over them.
 * Kept until the keyboard is gone or another field is typed in: a field is left a moment before the keyboard goes.
 */
function useTypingInPage(keyboardVisible: boolean): boolean {
  const typing = useRef(false)
  const at = typeof document === 'undefined' ? null : document.activeElement
  if (!keyboardVisible) typing.current = false
  else if (at && at !== document.body) typing.current = at.closest('.ltm-thinking-space-document-stage') !== null
  return typing.current
}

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
  // While a note is typed in; a list that went away under its own search took the search with it.
  const keyboardForPage = useTypingInPage(layout.keyboardVisible)
  const keyboardTakesRoom = isIos && keyboardForPage
  const roomBeside = layout.hasSidebar && !keyboardTakesRoom
  // iOS has the pane whatever the room (an iPad held upright, the iPhone's list screen).
  // Beside a note on the iPhone it lies off the screen: taken away, it came back at its top.
  const iosPane = isIos && (layout.mode === 'phone' || !keyboardTakesRoom)
  const isPane = roomBeside || iosPane

  useEffect(() => {
    if (roomBeside || keyboardForPage) setDrawerWanted(false)
  }, [roomBeside, keyboardForPage])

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
  const showList = useCallback(() => (isPane ? setCollapsed(false) : setDrawerWanted(true)), [isPane])

  return {
    /** The explorer is a pane, shown or folded away; else it is a drawer. */
    isPane,
    paneShown: isPane && !collapsed,
    /** Room for both panes, so the page stands beside the explorer rather than under it. */
    roomBeside,
    drawerShown: !roomBeside && drawerWanted,
    closeDrawer,
    /** Brings the list, as the pane or the drawer. */
    showList,
    headerHidden,
  }
}
