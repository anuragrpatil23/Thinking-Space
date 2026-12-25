import { useEffect, useRef } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { addNativeStepBlock, nativeStepsChangedBlock, topNativeStepBlock, type NativeStepBlock } from '@/services/lego_blocks/units/nativeStepsBlock'
import { closeTopOverlayBlock } from '@/services/lego_blocks/units/overlayStackBlock'

/**
 * Generic "go to previous screen" for the iPhone push-nav system.
 *
 * Different tabs (and different content types within a tab) close in different
 * ways — RSS viewers, browser overlays, notebook views, inline files. Rather
 * than hardcoding the back chevron + edge-swipe to one specific close handler,
 * each tab orchestrator declares: "while this content is active, here's how
 * to go back." When the native pop fires, the topmost registered handler runs.
 *
 * Usage:
 *   useNativeBackHandlerBlock({
 *     active: hasInlineContentForPhone,
 *     route: '/feed',
 *     onBack: () => {
 *       // priority cascade — close whatever's on top
 *       if (rssArticle) { setRssArticle(null); return }
 *       if (browserUrl) { setBrowserUrl(null); return }
 *       if (filePath)   { setFilePath(null);   return }
 *     },
 *   })
 *
 * Stack semantics: last writer wins. If two components both go active at the
 * same time, the more recently mounted one takes precedence; when it
 * unregisters, the previous one is restored. Only those of the place in front
 * count: a page left open in a tab that stays loaded is not closed from another.
 * The phone's own list of steps is made from them (nativeStepsBlock.ts).
 */

/** A save that takes longer holds the page's slide no longer: it goes on, on the page it is of. */
const SAVE_WAIT_MS = 1_500

/** One step back: what lies over the page closes, else the top handler runs. True when the address stays as it is. */
export async function invokeNativeBackHandlerBlock(): Promise<boolean> {
  if (closeTopOverlayBlock()) return true
  const top = topNativeStepBlock()
  if (!top) return false
  try {
    const answer = top.onBack()
    if (!(answer instanceof Promise)) return answer === false
    const late = new Promise<false>((resolve) => { window.setTimeout(() => resolve(false), SAVE_WAIT_MS) })
    return await Promise.race([answer, late]) === false
  } catch (err) {
    console.error('[useNativeBackHandlerBlock] handler threw', err)
    return false
  }
}

interface UseNativeBackHandlerOptions {
  /** Register the handler while this is true; unregister when false. */
  active: boolean
  onBack: NativeStepBlock['onBack']
  /** The address Back leads to. */
  route: string
  /** How many of the phone's steps it stands for, when not one. */
  steps?: () => number
  /** For a page of another address that lies over this one: that address. Else it counts only while its own place is in front. */
  under?: string
  /** With `under`: that page was opened from here, so its own place's steps do not count (nativeStepsBlock). */
  alone?: boolean
}

export function useNativeBackHandlerBlock({ active, onBack, route, steps, under, alone }: UseNativeBackHandlerOptions): void {
  const now = useRef({ onBack, steps })
  now.current = { onBack, steps }
  // Asked, not registered anew: a page that comes back to the front keeps its place under the article over it
  const inFront = useRouteActivityListenerBlock(nativeStepsChangedBlock)

  useEffect(() => {
    if (!active) return
    return addNativeStepBlock({
      onBack: () => now.current.onBack(),
      route,
      count: () => now.current.steps?.() ?? 1,
      isInFront: () => inFront.current,
      under,
      alone,
    })
  }, [active, alone, inFront, route, under])
}
