import { useLayoutEffect, type RefObject } from 'react'
import { giveFocusBackBlock, useOverlayBlock } from '@/components/lego_blocks/hooks/shared/useOverlayBlock'

function OpenSheet({ sheet, layer, onClose }: { sheet: RefObject<HTMLElement | null>; layer: number; onClose: () => void }) {
  useOverlayBlock(sheet, { layer, modal: true, onClose, focusIn: 'always' })
  return null
}

/**
 * For a sheet that stays mounted while closed, off the window's edge, so that it can slide: open, it
 * behaves as every sheet does (Escape, Tab kept inside, the focus given back); closed, Tab and a
 * screen reader pass it by. Draw it after the sheet, which has `role="dialog"` and `tabIndex={-1}`.
 * Closed it is also `invisible`: iOS keeps a picture of whatever is fixed, off the edge too, some 11 MB for each copy.
 * One drawn only while open needs none of this: OverlaySurfaceBlock.
 */
export default function KeptSheetFocusBlock({ isOpen, ...rest }: { isOpen: boolean; sheet: RefObject<HTMLElement | null>; layer: number; onClose: () => void }) {
  const { sheet } = rest
  useLayoutEffect(() => {
    if (!sheet.current) return
    if (!isOpen) giveFocusBackBlock(sheet.current)
    sheet.current.inert = !isOpen // React 18 does not know the attribute
  }, [sheet, isOpen])
  return isOpen ? <OpenSheet {...rest} /> : null
}
