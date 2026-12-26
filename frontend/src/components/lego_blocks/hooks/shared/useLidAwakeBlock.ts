import { useCallback, useEffect, useState } from 'react'
import type { LidAwakeStateBlock } from '@/services/lego_blocks/units/lidAwakeTypesBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

/** How it stands on this computer; null until it is known, and where there is no desktop app. Read again when the window
 *  comes to the front: the charger may be out by then. */
export function useLidAwakeBlock() {
  const [state, setState] = useState<LidAwakeStateBlock | null>(null)
  const [isAsking, setIsAsking] = useState(false)
  const read = useCallback(async () => { setState(await window.electronAPI?.lidAwakeRead?.().catch(() => null) ?? null) }, [])
  useEffect(() => {
    void read()
    const onFront = () => { void read() }
    window.addEventListener('focus', onFront)
    return () => window.removeEventListener('focus', onFront)
  }, [read])
  const change = useCallback(async (on: boolean) => {
    setIsAsking(true)
    const answer = await window.electronAPI?.lidAwakeSet?.(on).catch(() => 'failed' as const)
    // A no in macOS's window is an answer, not an error
    if (answer === 'failed') showTabErrorNoticeBlock(on ? 'Could not switch it on' : 'Could not switch it off', new Error('macOS did not let it through. An administrator of this Mac has to allow it.'))
    await read()
    setIsAsking(false)
  }, [read])
  return { state, isAsking, change }
}
