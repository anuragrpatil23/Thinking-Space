import { useCallback, useEffect, useRef } from 'react'

import {
  excalidrawSaveGuardBlock,
  excalidrawTextCharsBlock,
  type ExcalidrawSaveTriggerBlock,
} from '@/services/lego_blocks/units/excalidrawSaveGuardBlock'
import { parseExcalidrawSceneRawBlock } from '@/services/lego_blocks/units/excalidrawSceneReadBlock'

type TextElementsBlock = ReadonlyArray<{ type?: unknown; text?: unknown }>

/** Refuses to write a drawing that lost most of itself: the elements to save can come from the canvas's API at
 *  the stage the app was seen dying at on iPad, attached with the scene not yet in it. See
 *  docs/contracts/DURABILITY.md.
 *
 *  What is on disk is counted once per open, by the first save, then carried forward from this page's own
 *  writes. Parsing it at every auto-save would put a multi-megabyte `JSON.parse` (4.59M characters for the
 *  drawing this guard was written for) on the device that is already running out of memory.
 *
 *  Staleness after an *external* edit is deliberate and harmless: a stale count only makes the guard more or
 *  less strict, and a genuine external edit is caught by the mtime/hash conflict check regardless. */
export function useDrawingShrinkGuardBlock(path: string) {
  /** Of the drawing as it stands on disk. Null: not counted yet. */
  const onDiskRef = useRef<{ elements: number; textChars: number } | null>(null)
  // A different document means a different baseline.
  useEffect(() => { onDiskRef.current = null }, [path])

  /** `landed` is called when the write is in the file. */
  const judge = useCallback((content: string, elements: readonly unknown[], trigger: ExcalidrawSaveTriggerBlock) => {
    if (onDiskRef.current === null) {
      const onDisk = parseExcalidrawSceneRawBlock(content)?.elements ?? []
      onDiskRef.current = { elements: onDisk.length, textChars: excalidrawTextCharsBlock(onDisk as TextElementsBlock) }
    }
    const next = { elements: elements.length, textChars: excalidrawTextCharsBlock(elements as TextElementsBlock) }
    const verdict = excalidrawSaveGuardBlock({
      baselineElementCount: onDiskRef.current.elements,
      nextElementCount: next.elements,
      baselineTextChars: onDiskRef.current.textChars,
      nextTextChars: next.textChars,
      trigger,
    })
    return { verdict, landed: () => { onDiskRef.current = next } }
  }, [])

  return judge
}
