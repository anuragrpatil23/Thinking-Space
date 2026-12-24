import { useEffect, useRef, type MutableRefObject } from 'react'

import { onFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

/** Where the file this page opened at `path` is now. It can be renamed while something is typed (iCloud can take
 *  seconds over it), and the page that goes away for the new one saves its last words there, not to a name that is gone. */
export function useFilePlaceBlock(path: string): MutableRefObject<string> {
  const place = useRef(path)
  const opened = useRef(path)
  if (opened.current !== path) {
    opened.current = path
    place.current = path
  }
  useEffect(() => onFileMovedBlock((from, to) => { place.current = remapPathAfterMoveBlock(place.current, from, to) }), [])
  return place
}
