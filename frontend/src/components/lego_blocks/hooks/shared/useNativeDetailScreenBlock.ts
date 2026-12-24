import { useCallback, useMemo, useRef } from 'react'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import {
  popNativeNavigationBlock,
  pushNativeWithForwardBlock,
  setNativeNavigationStackBlock,
} from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

/**
 * A screen opened over a page on the iPhone, such as an article over its list,
 * made a real step of the phone's navigation: it slides in, and the back
 * chevron and the edge swipe close it. Without the step, Back skipped the
 * article and left the page it came from (F9's Feed went to F9's menu), and a
 * page with no step under it had no way out at all: the reader hides its close
 * button on iOS.
 *
 * `open(change)` shows the screen; once it is shown, `open` just runs the
 * change (the next article replaces this one, it is not another step).
 * `close()` goes back the native way where a step was pushed, so the phone's
 * stack and the screen agree; elsewhere it runs `onBack` at once.
 * `seed`: start the phone's stack at `route` first. Leave it off where the
 * page itself is already a pushed step (a workspace page opened from its
 * sidebar), so Back still returns there afterwards.
 */
export function useNativeDetailScreenBlock({ route, shown, onBack, seed = true }: {
  route: string
  shown: boolean
  onBack: () => void
  seed?: boolean
}): { open: (change: () => void) => void; close: () => void } {
  const { layout } = useUILayoutBlock()
  const iPhone = layout.surface === 'capacitor-ios' && layout.mode === 'phone'
  const shownRef = useRef(shown)
  shownRef.current = shown
  const pushedRef = useRef(false)
  const onBackRef = useRef(onBack)
  onBackRef.current = onBack

  const back = useCallback(() => {
    pushedRef.current = false
    onBackRef.current()
  }, [])
  useNativeBackHandlerBlock({ active: iPhone && shown, onBack: back, route })

  const open = useCallback((change: () => void) => {
    if (!(iPhone && isCapacitorNative()) || shownRef.current) {
      change()
      return
    }
    void (async () => {
      try {
        if (seed) await setNativeNavigationStackBlock([route])
        await pushNativeWithForwardBlock(route, () => {
          pushedRef.current = true
          change()
        })
      } catch (err) {
        console.warn('[NativeDetailScreen] push failed, showing it in place', err)
        change()
      }
    })()
  }, [iPhone, route, seed])

  const close = useCallback(() => {
    if (!pushedRef.current) {
      back()
      return
    }
    // The pop comes back as a native "back", which runs the handler above
    void popNativeNavigationBlock().catch(back)
  }, [back])

  return useMemo(() => ({ open, close }), [open, close])
}
