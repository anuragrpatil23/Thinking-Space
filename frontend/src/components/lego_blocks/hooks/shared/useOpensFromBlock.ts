import { useLayoutEffect, useState, type RefObject } from 'react'
import { askedFromBlock } from '@/services/lego_blocks/units/askedFromBlock'

/** Makes a surface with `ltm-opens` grow out of the place it was asked for from. Set once, as it opens. */
export function useOpensFromBlock(surface: RefObject<HTMLElement | null>): void {
  // Read while drawing: once it is on screen, its own field may have taken the focus
  const [from] = useState(askedFromBlock)
  useLayoutEffect(() => {
    const element = surface.current
    if (!element || !from) return
    const box = element.getBoundingClientRect()
    element.style.transformOrigin = `${Math.round(from.x - box.left)}px ${Math.round(from.y - box.top)}px`
  }, [surface, from])
}
