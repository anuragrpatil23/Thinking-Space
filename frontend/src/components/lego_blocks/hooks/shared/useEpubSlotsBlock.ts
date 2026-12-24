import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import type { EpubPageFlipRendererBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import type { EpubSettingBlock } from '@/components/lego_blocks/units/epubSettingBlock'
import type { EpubReaderPrefsBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import type { View } from '@/vendor/foliate-js/view.js'

export interface EpubSlotBlock {
  key: string
  left: number
  top: number
  width: number
  height: number
  data: Record<string, string>
}

/* The places on the page showing that the book keeps free for something live,
   in the book's coordinates. */
export function useEpubSlotsBlock({ slotSelector, viewRef, bookRef, flowRef, deskSize, setting }: {
  slotSelector: string | undefined
  viewRef: MutableRefObject<View | null>
  bookRef: MutableRefObject<HTMLElement | null>
  flowRef: MutableRefObject<EpubReaderPrefsBlock['flow']>
  deskSize: { width: number; height: number }
  setting: EpubSettingBlock
}): {
  slots: EpubSlotBlock[]
  measureSlots: () => void
  /** For a turn: what lies over this page leaves with it. */
  clearSlots: () => void
} {
  const [slots, setSlots] = useState<EpubSlotBlock[]>([])
  const slotSelectorRef = useRef(slotSelector)
  slotSelectorRef.current = slotSelector

  const measureSlots = useCallback(() => {
    const selector = slotSelectorRef.current
    const view = viewRef.current
    const stage = bookRef.current
    const next: EpubSlotBlock[] = []
    if (selector && view?.renderer && stage && flowRef.current === 'paginated') {
      const renderer = view.renderer as unknown as EpubPageFlipRendererBlock
      const stageRect = stage.getBoundingClientRect()
      /* The pages showing: foliate centres them in the renderer. A slot on
         a neighbouring page lies outside this band. */
      const rendererRect = renderer.getBoundingClientRect()
      const pagesLeft = rendererRect.left + (rendererRect.width - renderer.size) / 2
      for (const { doc, index } of renderer.getContents()) {
        const frame = doc.defaultView?.frameElement
        if (!frame) continue
        const frameRect = frame.getBoundingClientRect()
        doc.querySelectorAll<HTMLElement>(selector).forEach((element, order) => {
          const rect = element.getBoundingClientRect()
          const centre = frameRect.left + rect.left + rect.width / 2
          if (rect.width < 1 || rect.height < 1 || centre < pagesLeft || centre > pagesLeft + renderer.size) return
          next.push({
            key: `${index}:${order}`,
            left: Math.round(frameRect.left + rect.left - stageRect.left),
            top: Math.round(frameRect.top + rect.top - stageRect.top),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            data: { ...element.dataset } as Record<string, string>,
          })
        })
      }
    }
    setSlots((prev) => (
      prev.length === next.length && prev.every((slot, i) => {
        const other = next[i]
        return slot.key === other.key && slot.left === other.left && slot.top === other.top
          && slot.width === other.width && slot.height === other.height
      }) ? prev : next
    ))
  }, [bookRef, flowRef, viewRef])

  /* A change of size or look lays the book out again; the slots follow once
     it has settled. */
  const { prefs, look, spread } = setting
  useEffect(() => {
    const timer = window.setTimeout(measureSlots, 400)
    return () => window.clearTimeout(timer)
  }, [measureSlots, deskSize, prefs, look, spread, slotSelector])

  const clearSlots = useCallback(() => setSlots((prev) => (prev.length > 0 ? [] : prev)), [])

  return { slots, measureSlots, clearSlots }
}
