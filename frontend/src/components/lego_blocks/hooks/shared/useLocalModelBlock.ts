// The local model as it is now, for a screen that shows it. Asked when the screen opens and when
// the window gets focus back (a model is switched in another program), and heard whenever the
// engine changes. No timer runs for it (docs/contracts/ENERGY.md).

import { useCallback, useEffect, useState } from 'react'
import {
  askLocalModelBlock,
  currentLocalModelBlock,
  subscribeLocalModelBlock,
} from '@/services/lego_blocks/integrations/intelligence/localModelBlock'

/** `requested`: the model chosen for what the screen is about, instead of the one saved with the server. */
export function useLocalModelBlock(requested: string | null = null) {
  const [, setHeard] = useState(0)
  const [checking, setChecking] = useState(false)

  const refresh = useCallback(async () => {
    setChecking(true)
    try {
      await askLocalModelBlock({ force: true })
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    const stop = subscribeLocalModelBlock(() => {
      setHeard(count => count + 1)
      // The engine came back, or has another model: what the server said before is gone, so ask once more.
      const now = currentLocalModelBlock()
      if (now.saved && now.up && now.unasked) void askLocalModelBlock()
    })
    const onFocus = () => { void refresh() }
    window.addEventListener('focus', onFocus)
    void refresh()
    return () => {
      stop()
      window.removeEventListener('focus', onFocus)
    }
  }, [refresh])

  return { local: currentLocalModelBlock(requested), checking, refresh }
}
