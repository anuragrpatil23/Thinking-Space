import { useEffect } from 'react'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { isPopoverOpenBlock, onOverlaysChangedBlock, pressOutsidePageBlock } from '@/services/lego_blocks/units/overlayStackBlock'
import { addTopChromeListenerBlock, setMenuOpenBlock } from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

/** A menu of the page closes on a touch on the iPhone's and iPad's own bars, which the page does not hear: the shell is told that one is open, and says so when it is pressed. */
export function useNativeMenuOpenBlock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !isCapacitorNative()) return
    // Told at the start too: a page that iOS ended with a menu open left the shell's bars waiting for it to close
    let told: boolean | null = null
    const tell = () => {
      const open = isPopoverOpenBlock()
      if (open === told) return
      told = open
      void setMenuOpenBlock(open).catch(() => {})
    }
    tell()
    const stop = onOverlaysChangedBlock(tell)
    const pressed = addTopChromeListenerBlock('topChromePressOutside', pressOutsidePageBlock)
    return () => {
      stop()
      if (told) void setMenuOpenBlock(false).catch(() => {})
      void pressed.then((handle) => handle.remove()).catch(() => {})
    }
  }, [enabled])
}
