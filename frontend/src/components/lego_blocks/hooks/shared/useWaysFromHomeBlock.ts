import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { HOME_SECTION_PAGES_BLOCK, type HomeSectionBlock } from '@/services/lego_blocks/units/homeSectionPagesBlock'
import { pushNativeNavigationBlock, setNativeNavigationStackBlock } from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

const FILES = '/thinking-space'
const noteOf = (search: string) => new URLSearchParams(search).get('file')

/**
 * The ways out of the phone's Home, each one step above it. `isNative`: the iPhone's shell, where a page slides in
 * and Back slides it away. Elsewhere a way is a plain change of address.
 *
 * A note opens in Files, but Back leads to Home as long as it is the note that was opened here: for that time Home's
 * own step stands for the way back, and those of Files do not count. A link followed in it is Files' again.
 */
export function useWaysFromHomeBlock(isNative: boolean) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()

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

  const [opened, setOpened] = useState<string | null>(null)
  const isOnScreen = opened !== null && pathname === FILES && noteOf(search) === opened
  const wasOnScreen = useRef(false)
  useEffect(() => {
    if (wasOnScreen.current && !isOnScreen) setOpened(null)
    wasOnScreen.current = isOnScreen
  }, [isOnScreen])
  const openNote = useCallback((address: string) => {
    wasOnScreen.current = false
    setOpened(noteOf(address.slice(address.indexOf('?'))))
    slideTo(address)
  }, [slideTo])
  useNativeBackHandlerBlock({
    active: isNative && isOnScreen,
    route: '/',
    under: FILES,
    alone: true,
    onBack: () => { navigate('/'); return false },
  })

  return { openSection, openNote }
}
