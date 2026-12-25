import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { NOTICE_PLACE_CLASS_BLOCK, NoticeLineBlock } from '@/components/lego_blocks/units/ui/NoticeLineBlock'
import { APP_NAME_BLOCK } from '@/services/lego_blocks/units/appNameBlock'

const EVENT = 'app:closed-unexpectedly'
type Closed = 'app' | 'page'
type Told = Window & { __closedUnexpectedly?: Closed }

/** What main left here, taken: it is said once. */
function takeClosed(): Closed | null {
  const said = (window as Told).__closedUnexpectedly ?? null
  delete (window as Told).__closedUnexpectedly
  return said
}

/**
 * After a crash, once: one quiet line that leads to the report (Settings, About). The desktop app's
 * main process says so when the page is there (electron/src/lego_blocks/problemsBlock.ts), which
 * may be before or after this is drawn. Nothing says so on the web, iPhone and iPad.
 */
export default function ClosedUnexpectedlyBlock() {
  const navigate = useNavigate()
  const [closed, setClosed] = useState<Closed | null>(null)
  useEffect(() => {
    const look = () => { const said = takeClosed(); if (said) setClosed(said) }
    look()
    window.addEventListener(EVENT, look)
    return () => window.removeEventListener(EVENT, look)
  }, [])
  if (!closed) return null
  return (
    <div role="status" className={NOTICE_PLACE_CLASS_BLOCK}>
      <NoticeLineBlock
        text={closed === 'app' ? `${APP_NAME_BLOCK} closed unexpectedly.` : `${APP_NAME_BLOCK}’s window stopped unexpectedly.`}
        action={{ label: 'Show report', run: () => navigate('/settings?tab=about') }}
        onDismiss={() => setClosed(null)}
      />
    </div>
  )
}
