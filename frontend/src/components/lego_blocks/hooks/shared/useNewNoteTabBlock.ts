import { useEffect, useMemo, useRef, useState } from 'react'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { isNewNoteRouteBlock, NEW_NOTE_ROUTE_BLOCK } from '@/services/lego_blocks/units/leftPlaceBlock'
import { askForNewNoteBlock, TODAYS_NOTE_BLOCK, type AskedNoteBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'

/** One touch to a note that takes typing: New Note in front, in its one tab, with a new note started, or with today's.
 *  On the iPhone's layout Back leads from it to the tab it was asked for in, until one goes elsewhere.
 *  Called once, by the app; the two functions stay the same ones. */
export function useNewNoteTabBlock({ openPlaceInTab, selectTab, tabs, activeTabId, currentRoute, onPhone }: {
  openPlaceInTab: (route: string) => void
  selectTab: (tabId: string) => void
  tabs: { id: string }[]
  activeTabId: string
  currentRoute: string
  onPhone: boolean
}): { openNewNote: () => void; openTodaysNote: () => void } {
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

  const now = useRef({ activeTabId, onNewNote, openPlaceInTab })
  now.current = { activeTabId, onNewNote, openPlaceInTab }
  return useMemo(() => {
    const open = (asked: AskedNoteBlock) => {
      askForNewNoteBlock(asked)
      if (!now.current.onNewNote) setCameFrom(now.current.activeTabId)
      now.current.openPlaceInTab(NEW_NOTE_ROUTE_BLOCK)
    }
    return { openNewNote: () => open(null), openTodaysNote: () => open(TODAYS_NOTE_BLOCK) }
  }, [])
}
