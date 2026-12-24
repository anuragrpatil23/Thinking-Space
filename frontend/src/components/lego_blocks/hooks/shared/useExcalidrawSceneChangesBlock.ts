import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { ParsedExcalidrawScene } from '@/services/lego_blocks/integrations/excalidrawFileBlock'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { readZoomFromAppState } from '@/services/lego_blocks/integrations/excalidrawViewportBlock'
import { excalidrawSceneMarkBlock } from '@/services/lego_blocks/units/excalidrawSceneDeltaBlock'
import { createPacedDeliveryBlock } from '@/services/lego_blocks/units/pacedDeliveryBlock'

const INTERVAL_MS_BLOCK = 320
const INTERVAL_LARGE_SCENE_MS_BLOCK = 640
/* iOS reports only that something changed, once the hand has rested: handing
   the scene over during a stroke is felt under the Pencil. */
const IOS_REST_MS_BLOCK = 1200
const IOS_REST_LARGE_SCENE_MS_BLOCK = 1800
const ZOOM_EPSILON_BLOCK = 0.0005
const NOTHING_BUT_THE_NEWS_BLOCK: ParsedExcalidrawScene = { elements: [], appState: {}, files: {} }

export interface ExcalidrawCanvasChangeBlock {
  elements: readonly unknown[]
  appState: Record<string, unknown>
  files: Record<string, unknown>
}

/* Tells the owner that the drawing changed, which is what gets it saved
   (useDrawingSaveBlock). Excalidraw reports every move of the pointer and the
   view; only a change of the shapes or pictures is news. A shape that is moved is
   changed in place, in the list that was there: what is new is read from the
   versions, at the pace of the telling and not at the pointer's.

   After every new `content` the next report is passed on even if nothing
   changed: the save counts on hearing the canvas once after it has put the
   file's new text in, and ignores that one. */
export function useExcalidrawSceneChangesBlock({ api, content, onSceneChange, large, isIos }: {
  api: ExcalidrawCanvasApiBlock | null
  content: string
  onSceneChange?: (scene: ParsedExcalidrawScene) => void
  large: boolean
  isIos: boolean
}): (change: ExcalidrawCanvasChangeBlock) => void {
  const tellRef = useRef(onSceneChange)
  tellRef.current = onSceneChange
  const toldRef = useRef<{ mark: string; files: Record<string, unknown> } | null>(null)
  const restRef = useRef<number | null>(null)
  const zoomRef = useRef<number | null>(null)

  const paced = useMemo(() => createPacedDeliveryBlock<ExcalidrawCanvasChangeBlock>(
    large ? INTERVAL_LARGE_SCENE_MS_BLOCK : INTERVAL_MS_BLOCK,
    (change) => {
      const mark = excalidrawSceneMarkBlock(change.elements)
      if (toldRef.current?.mark === mark && toldRef.current.files === change.files) return
      tellRef.current?.({ elements: change.elements as unknown[], appState: change.appState, files: change.files })
      toldRef.current = { mark, files: change.files }
    },
  ), [large])

  useEffect(() => {
    toldRef.current = null
    return () => {
      paced.reset()
      if (restRef.current !== null) window.clearTimeout(restRef.current)
      restRef.current = null
    }
  }, [content, paced])

  useEffect(() => {
    zoomRef.current = api?.getViewportStateBlock().zoom ?? null
  }, [api, content])

  return useCallback((change) => {
    if (!tellRef.current) return
    if (!isIos) {
      paced.push(change)
      return
    }
    /* A pinch is not a change of the drawing. */
    const zoom = readZoomFromAppState(change.appState)
    const before = zoomRef.current
    if (zoom !== null) zoomRef.current = zoom
    if (zoom !== null && before !== null && Math.abs(zoom - before) > ZOOM_EPSILON_BLOCK) return
    if (restRef.current !== null) window.clearTimeout(restRef.current)
    restRef.current = window.setTimeout(() => {
      restRef.current = null
      tellRef.current?.(NOTHING_BUT_THE_NEWS_BLOCK)
    }, large ? IOS_REST_LARGE_SCENE_MS_BLOCK : IOS_REST_MS_BLOCK)
  }, [isIos, large, paced])
}
