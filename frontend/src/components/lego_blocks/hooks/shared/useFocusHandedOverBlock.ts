import { useEffect, useRef } from 'react'
import { isFocusNowhereBlock } from '@/components/lego_blocks/units/windowPartsBlock'
import { isMovingByKeyboardBlock } from '@/services/lego_blocks/units/keyboardNavBlock'

/**
 * For a button that goes away when it is pressed, because a mode begins or ends ("Select", "Remove read articles"):
 * the focus goes on to the button that `next` gives, and not to the top of the window. Only for a person on the
 * keyboard, and only when nothing else has taken it.
 */
export function useFocusHandedOverBlock(isOn: boolean, next: (isOn: boolean) => HTMLElement | null | undefined) {
  const was = useRef(isOn)
  const latest = useRef(next)
  latest.current = next
  useEffect(() => {
    if (was.current === isOn) return
    was.current = isOn
    if (isFocusNowhereBlock() && isMovingByKeyboardBlock()) latest.current(isOn)?.focus({ preventScroll: true })
  }, [isOn])
}
