import { useEffect, useLayoutEffect } from 'react'
import { USUAL_BODY_SIZE_BLOCK } from '@/services/lego_blocks/units/systemTextSizeBlock'
import { setDeviceTextPointsBlock, startTextSizeBlock } from '@/services/lego_blocks/units/textSizeChoiceBlock'

/**
 * The size of the app's text: the one chosen in the app, and with none chosen the one in the
 * iPhone's and iPad's own Settings. WebKit gives Apple's body font that size, so a hidden line in it is measured, once and whenever its height changes.
 */
export function useSystemTextSizeBlock(enabled: boolean) {
  useLayoutEffect(startTextSizeBlock, [])
  useEffect(() => {
    if (!enabled) return
    const line = document.createElement('span')
    line.dataset.ltmSystemText = ''
    line.setAttribute('aria-hidden', 'true')
    line.textContent = 'A'
    document.body.append(line)
    const tell = () => setDeviceTextPointsBlock(parseFloat(getComputedStyle(line).fontSize))
    const watch = new ResizeObserver(tell)
    watch.observe(line)
    tell()
    return () => {
      watch.disconnect()
      line.remove()
      setDeviceTextPointsBlock(USUAL_BODY_SIZE_BLOCK)
    }
  }, [enabled])
}
