import { useEffect, useRef } from 'react'
import { Info, TriangleAlert, X } from 'lucide-react'

import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

const MESSAGE_SHOWN_MS = 6000

/** What New Note has to say, under its title bar. A message goes by itself; an
 *  error stays until the next action clears it. */
export default function NoteNoticesBlock({ message, messageStays, error, onDismiss }: {
  message: string | null
  /** This one is to be read: only a person takes it away. */
  messageStays: boolean
  error: string | null
  /** Takes the message away. */
  onDismiss: () => void
}) {
  const dismissRef = useRef(onDismiss)
  dismissRef.current = onDismiss
  useEffect(() => {
    if (!message || messageStays) return
    const timer = window.setTimeout(() => dismissRef.current(), MESSAGE_SHOWN_MS)
    return () => window.clearTimeout(timer)
  }, [message, messageStays])

  if (!message && !error) return null
  return (
    <div className="shrink-0 bg-card px-4 pb-2 dark:bg-background">
      <div className="space-y-2">
        {/* Notices, not alarms (2026-10-29): a slim line centred under the bar,
            sized to its words. Note *save* failures never come here — the
            status line owns those. Information fades on its own; an error
            stays until the next action clears it. */}
        {message && (
          <div className="ltm-animate-fade-in mx-auto flex w-fit max-w-2xl items-center gap-2 rounded-control border border-border/60 bg-muted/40 py-1.5 pl-3 pr-1 text-body text-muted-foreground">
            <Info className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0">{message}</span>
            <IconButtonBlock size="sm" icon={X} label="Dismiss" className="-my-1" onClick={onDismiss} />
          </div>
        )}
        {error && (
          <div className="mx-auto flex w-fit max-w-2xl items-center gap-2 rounded-control border border-destructive-vivid/30 bg-destructive-vivid/5 px-3 py-1.5 text-body text-destructive-strong">
            <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0">{error}</span>
          </div>
        )}
      </div>
    </div>
  )
}
