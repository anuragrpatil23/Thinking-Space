import { useCallback, useEffect, useRef, useState } from 'react'

import { useFingerTapBlock } from '@/components/lego_blocks/hooks/shared/useFingerTapBlock'

/**
 * A full page on the iPhone and iPad: a finger's tap on it shows the controls, the next hides them.
 * What counts as such a tap: `useFingerTapBlock`.
 *
 * `hear` takes every pointerdown and click of the page, also those of a book's own frames, whose
 * events never reach this document.
 */
export function useReaderTapControlsBlock({ on, isBusy }: { on: boolean; isBusy: () => boolean }): {
  controlsShown: boolean
  hear: (event: Event) => void
} {
  const [shown, setShown] = useState(false)
  useEffect(() => { setShown(false) }, [on])
  const listening = useRef(on)
  listening.current = on
  const hearTap = useFingerTapBlock({ isBusy, onTap: () => setShown(now => !now) })
  const hear = useCallback((event: Event) => { if (listening.current) hearTap(event) }, [hearTap])
  return { controlsShown: on && shown, hear }
}
