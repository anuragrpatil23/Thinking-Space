import { useEffect } from 'react'
import { textGrowthBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'

const NAMES = ['read', 'text', 'small', 'title'] as const

/**
 * The size of text chosen in the iPhone's and iPad's Settings, told to the style sheet
 * (themes/text-size.css). WebKit gives Apple's own body font that size, so a hidden line in it is
 * measured, once and whenever its height changes. At the usual size nothing at all is set.
 */
export function useSystemTextSizeBlock(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const root = document.documentElement
    const line = document.createElement('span')
    line.dataset.ltmSystemText = ''
    line.setAttribute('aria-hidden', 'true')
    line.textContent = 'A'
    document.body.append(line)
    const clear = () => {
      delete root.dataset.ltmText
      NAMES.forEach(name => root.style.removeProperty(`--grow-${name}`))
    }
    const tell = () => {
      const growth = textGrowthBlock(parseFloat(getComputedStyle(line).fontSize))
      if (growth.size === 'usual') return clear()
      root.dataset.ltmText = growth.size
      NAMES.forEach(name => root.style.setProperty(`--grow-${name}`, String(growth[name])))
    }
    const watch = new ResizeObserver(tell)
    watch.observe(line)
    tell()
    return () => {
      watch.disconnect()
      line.remove()
      clear()
    }
  }, [enabled])
}
