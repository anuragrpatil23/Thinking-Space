import { useEffect, useRef } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

/**
 * Something the page asks of the shell (`claim`, which returns how to give it back), held while `wanted`
 * and only while its page is the one in front: pages stay loaded behind other tabs. Does not draw the
 * page again.
 */
export function useClaimInFrontBlock(wanted: boolean, claim: () => () => void): void {
  const release = useRef<(() => void) | null>(null)
  const now = useRef({ wanted, claim })
  now.current = { wanted, claim }
  const hold = useRef((held: boolean) => {
    if (held === (release.current !== null)) return
    release.current?.()
    release.current = held ? now.current.claim() : null
  }).current
  const active = useRouteActivityListenerBlock((shown) => hold(shown && now.current.wanted))
  useEffect(() => { hold(wanted && active.current) }, [active, hold, wanted])
  useEffect(() => () => hold(false), [hold])
}
