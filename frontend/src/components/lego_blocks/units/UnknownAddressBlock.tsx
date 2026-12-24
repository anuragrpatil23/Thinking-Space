import { useEffect, useRef } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { currentAddressBlock } from '@/services/lego_blocks/units/movedAddressesBlock'

/**
 * An address no page answers to: a tab this build does not have, a page that was removed. It opens where
 * that page is now, or Home, and then says so: without a word one thinks one clicked wrong. There must always be a route: with none, the router logs a warning at every
 * draw, the app's debug log shows it, that is another draw, and the app hangs (2026-12-22).
 */
export function UnknownAddressBlock() {
  const { pathname, search } = useLocation()
  const here = `${pathname}${search}`
  const now = currentAddressBlock(here)
  const isGone = now === here
  const said = useRef(false)
  useEffect(() => {
    if (!isGone || said.current) return
    said.current = true
    showTabNoticeBlock({ text: 'That page isn’t here any more, so Home opened instead.' })
  }, [isGone])
  return <Navigate to={isGone ? '/' : now} replace />
}
