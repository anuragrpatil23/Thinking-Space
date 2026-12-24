import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { readBoardInboxBlock } from '@/services/lego_blocks/integrations/boardInboxBlock'
import { isBeforeFirstNoteBlock } from '@/services/lego_blocks/integrations/firstNoteBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { homeCanvasStorage } from '@/services/lego_blocks/integrations/homeCanvasStorageBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

/** Whether nobody has written anything here yet. False until that is certain, so somebody's Home never waits for it.
 *  Asked once; while it is true, again when Home is shown again and after a sync. */
export function useBeforeFirstNoteBlock(): boolean {
  const [isBefore, setBefore] = useState(false)
  const isBeforeRef = useRef(false)
  const ask = useCallback(() => {
    isBeforeFirstNoteBlock({ fs: getVaultFS(), readBoard: homeCanvasStorage.read, readInbox: readBoardInboxBlock })
      .catch(() => false)
      .then(answer => { isBeforeRef.current = answer; setBefore(answer) })
  }, [])
  useEffect(ask, [ask])

  useRouteActivityListenerBlock(active => { if (active && isBeforeRef.current) ask() })
  useEffect(() => addGlobalSyncRefreshListenerBlock(() => { if (isBeforeRef.current) ask() }), [ask])
  return isBefore
}
