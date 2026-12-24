import { useEffect, useRef } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { acquireNativeChromeImmersionBlock } from '@/services/lego_blocks/units/nativeChromeImmersionBlock'

/**
 * Hold a native-chrome immersion lease while `active` is true: the iOS native bars and veil hide, so
 * that a web overlay (focus mode, a sheet, a dialog) owns the screen. Let go while its place is behind
 * another (places stay mounted), or the bars would be missing there. No-op on surfaces without native
 * chrome: App.tsx only folds the immersion state into the bridge when the native chrome is enabled.
 */
export function useNativeChromeImmersionBlock(active: boolean): void {
  const wanted = useRef(active)
  const release = useRef<(() => void) | null>(null)
  const hold = useRef((on: boolean) => {
    if (on === (release.current !== null)) return
    release.current?.()
    release.current = on ? acquireNativeChromeImmersionBlock() : null
  }).current
  const shown = useRouteActivityListenerBlock(now => hold(now && wanted.current))
  useEffect(() => {
    wanted.current = active
    hold(active && shown.current)
  }, [active, hold, shown])
  useEffect(() => () => hold(false), [hold])
}
