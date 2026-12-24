import { useEffect, useRef } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { claimDarkTopBlock } from '@/services/lego_blocks/units/topChromeAppearanceBlock'

/** This page is dark under the clock, for as long as it is the page in front. Does not draw the page again. */
export function useDarkTopBlock(isDark: boolean): void {
  const release = useRef<(() => void) | null>(null)
  const isDarkRef = useRef(isDark)
  isDarkRef.current = isDark
  const hold = useRef((shown: boolean) => {
    if (shown === (release.current !== null)) return
    release.current?.()
    release.current = shown ? claimDarkTopBlock() : null
  }).current
  const active = useRouteActivityListenerBlock((shown) => hold(shown && isDarkRef.current))
  useEffect(() => { hold(isDark && active.current) }, [active, hold, isDark])
  useEffect(() => () => hold(false), [hold])
}
