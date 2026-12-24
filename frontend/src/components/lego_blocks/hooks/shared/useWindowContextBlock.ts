import { useEffect, useState } from 'react'
import { getWindowContextBlock, subscribeWindowContextBlock, type WindowContextBlock } from '@/services/lego_blocks/units/windowContextBlock'

/** Which of the app's windows this is, and whether it is the one that does the background work. */
export function useWindowContextBlock(): WindowContextBlock {
  const [windowContext, setWindowContext] = useState<WindowContextBlock>(getWindowContextBlock)

  useEffect(() => {
    return subscribeWindowContextBlock((nextContext) => {
      setWindowContext((prev) => (
        prev.browserWindowId === nextContext.browserWindowId
          && prev.sessionId === nextContext.sessionId
          && prev.isMainWindow === nextContext.isMainWindow
          && prev.isBackgroundAuthority === nextContext.isBackgroundAuthority
          ? prev
          : nextContext
      ))
    })
  }, [])

  return windowContext
}
