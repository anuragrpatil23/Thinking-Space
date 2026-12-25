import { useCallback, useEffect, useRef, useState } from 'react'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { isNewNoteRouteBlock, NEW_NOTE_ROUTE_BLOCK } from '@/services/lego_blocks/units/leftPlaceBlock'
import { askForNewNoteBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'

/** One touch to a blank note that takes typing: New Note in front, in its one tab, with a new note started.
 *  On the iPhone's layout Back leads from it to the tab it was asked for in, until one goes elsewhere. */
export function useNewNoteTabBlock({ openPlaceInTab, selectTab, tabs, activeTabId, currentRoute, onPhone }: {
  openPlaceInTab: (route: string) => void
  selectTab: (tabId: string) => void
  tabs: { id: string }[]
  activeTabId: string
  currentRoute: string
  onPhone: boolean
}): () => void {
  const [cameFrom, setCameFrom] = useState<string | null>(null)
  const onNewNote = isNewNoteRouteBlock(currentRoute)
  const wasThere = useRef(onNewNote)
  useEffect(() => {
    if (wasThere.current && !onNewNote) setCameFrom(null)
    wasThere.current = onNewNote
  }, [onNewNote])

  useNativeBackHandlerBlock({
    active: onPhone && cameFrom !== null && tabs.some(tab => tab.id === cameFrom),
    route: NEW_NOTE_ROUTE_BLOCK,
    under: NEW_NOTE_ROUTE_BLOCK,
    // The tab has its own address, and the steps that are open in it
    onBack: () => { if (cameFrom !== null) selectTab(cameFrom); return false },
  })

  return useCallback(() => {
    askForNewNoteBlock()
    if (!onNewNote) setCameFrom(activeTabId)
    openPlaceInTab(NEW_NOTE_ROUTE_BLOCK)
  }, [activeTabId, onNewNote, openPlaceInTab])
}
