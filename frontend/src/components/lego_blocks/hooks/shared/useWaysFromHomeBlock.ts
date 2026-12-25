import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { HOME_SECTION_PAGES_BLOCK, type HomeSectionBlock } from '@/services/lego_blocks/units/homeSectionPagesBlock'
import { pushNativeNavigationBlock, setNativeNavigationStackBlock } from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

/**
 * The ways out of the phone's Home, each one step above it. `isNative`: the iPhone's shell, where a page slides in
 * and Back slides it away. Elsewhere a way is a plain change of address.
 * A note opens in Files, and Back leads to Home as from any file opened elsewhere (`leaveToWhereCameFromBlock`).
 */
export function useWaysFromHomeBlock(isNative: boolean) {
  const navigate = useNavigate()

  // The stack is set first so it is [home, page] when the push lands: that count is what the back gesture and the
  // arrow check. If the bridge rejects, it is a plain change of address.
  const slideTo = useCallback((address: string) => {
    if (!isNative) return navigate(address)
    void (async () => {
      try {
        await setNativeNavigationStackBlock(['/'])
        await pushNativeNavigationBlock(address)
      } catch (err) {
        console.warn(`[Home] native push to ${address} failed, falling back to navigate`, err)
        navigate(address)
      }
    })()
  }, [isNative, navigate])
  const openSection = useCallback((section: HomeSectionBlock) => slideTo(HOME_SECTION_PAGES_BLOCK[section].path), [slideTo])

  return { openSection, openNote: slideTo }
}
