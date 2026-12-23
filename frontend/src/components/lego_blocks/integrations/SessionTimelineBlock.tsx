import { useState } from 'react'
import { useTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
import { useSessionSummaryBlock } from '@/components/lego_blocks/hooks/useSessionSummaryBlock'
import SessionTranscriptBlock from '@/components/lego_blocks/integrations/SessionTranscriptBlock'
import { SessionShownFilesBlock } from '@/components/lego_blocks/integrations/SessionShownFilesBlock'
import LightMarkdownTextBlock from '@/components/lego_blocks/units/LightMarkdownTextBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { TONE_CLASS_BLOCK, type ToneBlock } from '@/components/lego_blocks/units/ui/toneClassBlock'
import { formatTabDayBlock, formatTabDurationBlock, formatTabMonthBlock } from '@/services/lego_blocks/units/tabFormatBlock'

/** What is known of a session's sitting. */
export interface TimelineSessionFactsBlock {
  title: string
  summary: string
  activeMs: number
  /** Its Claude Code id, to resume it; null for one that cannot be. */
  claudeId: string | null
  /** False when its transcript is not there any more. */
  canRead: boolean
}

export interface TimelineSessionBlock {
  /** The sitting, as `SessionTranscriptBlock` takes it. */
  id: string
  /** `2026-12-23`. */
  day: string
  /** When it began and ended, ISO. */
  from: string
  until: string
  /** Null: the stored title and summary are read, by `id`. */
  facts: TimelineSessionFactsBlock | null
  /** The title where none is stored. */
  fallbackTitle?: string
  /** A quiet word after its date and time, such as where it belongs. */
  note?: string
}

export interface TimelineSessionActionBlock { key: string; label: string; onClick: () => void }

const AT_FIRST = 8
const MORE_AT_ONCE = 100
const monthOf = (day: string) => day.slice(0, 7)

/** AI sessions on a thread of time, by month, in the order given. A click opens what one did, its transcript, and what can be done with it. */
export function SessionTimelineBlock({ sessions, tone, first = AT_FIRST, onResume, actionsFor }: {
  sessions: readonly TimelineSessionBlock[]
  /** The dots' colour; grey without one. */
  tone?: ToneBlock
  /** How many are shown before "n more". */
  first?: number
  /** Resume a session, by its Claude Code id; null where that cannot be done. Give the promise back, and its button says "Resuming…" until then. */
  onResume: ((claudeId: string) => unknown) | null
  /** What else the page can do with one, after Open transcript and Resume session. */
  actionsFor?: (session: TimelineSessionBlock) => TimelineSessionActionBlock[]
}) {
  const [count, setCount] = useState(first)
  const [reading, setReading] = useState<{ id: string; title: string } | null>(null)
  const more = Math.min(sessions.length - count, MORE_AT_ONCE)
  return (
    <>
      <ul>
        {sessions.slice(0, count).map((session, index) => {
          const Row = session.facts ? RowBlock : StoredRowBlock
          return (
            <li key={session.id}>
              {(index === 0 || monthOf(sessions[index - 1].day) !== monthOf(session.day)) && <p className="pb-1 pt-2 text-label font-medium text-muted-foreground">{formatTabMonthBlock(session.day)}</p>}
              <Row session={session} facts={session.facts} tone={tone} onRead={title => setReading({ id: session.id, title })} onResume={onResume} actionsFor={actionsFor} />
            </li>
          )
        })}
      </ul>
      {more > 0 && <Button variant="link" className="mt-1 text-label font-normal text-muted-foreground" onClick={() => setCount(count + more)}>{more} more</Button>}
      <SessionTranscriptBlock sittingId={reading?.id ?? null} topic={reading?.title} onClose={() => setReading(null)} />
    </>
  )
}

interface RowProps {
  session: TimelineSessionBlock
  /** Null when nothing is stored, undefined until that is known. */
  facts: TimelineSessionFactsBlock | null | undefined
  tone?: ToneBlock
  onRead: (title: string) => void
  onResume: ((claudeId: string) => unknown) | null
  actionsFor?: (session: TimelineSessionBlock) => TimelineSessionActionBlock[]
}

function StoredRowBlock(props: RowProps) {
  const stored = useSessionSummaryBlock(props.session.id)
  return <RowBlock {...props} facts={stored && { ...stored, canRead: true }} />
}

function RowBlock({ session, facts, tone, onRead, onResume, actionsFor }: RowProps) {
  const [isOpen, setOpen] = useState(false)
  const resuming = useTabTaskBlock(async (id: string) => { await onResume?.(id) })
  const title = facts?.title || (facts === undefined ? '' : session.fallbackTitle || 'Untitled session')
  const claudeId = facts?.claudeId ?? null
  const about = [formatTabDayBlock(session.day), facts && facts.activeMs > 0 && formatTabDurationBlock(facts.activeMs), session.note].filter(Boolean).join(', ')
  return (
    <div className="relative pl-5 before:absolute before:bottom-0 before:left-[3px] before:top-0 before:w-px before:bg-border">
      <span aria-hidden className={`absolute left-0 top-3 h-[7px] w-[7px] rounded-full ring-4 ring-sheet transition-colors ${isOpen ? 'bg-foreground' : tone ? TONE_CLASS_BLOCK[tone].dot : 'bg-muted-foreground'}`} />
      {/* A row that opens in place, on a thread of time; no kit button has this shape. */}
      <button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} className="-ml-2 block w-[calc(100%+0.5rem)] rounded-control px-2 py-1.5 text-left outline-none transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring">
        <span className={`block min-h-5 text-body leading-snug text-foreground [overflow-wrap:anywhere] ${isOpen ? '' : 'line-clamp-2'}`}>{title}</span>
        <span className="mt-0.5 block text-label tabular-nums text-muted-foreground">{about}</span>
      </button>
      {isOpen && (
        <div className="ltm-animate-fade-in pb-3 pt-1">
          {facts?.summary ? <div className="text-body leading-relaxed text-muted-foreground"><LightMarkdownTextBlock text={facts.summary} /></div> : facts !== undefined && <p className="text-body text-muted-foreground">No summary.</p>}
          {claudeId && <SessionShownFilesBlock sessionId={claudeId} label="Shown to you" since={session.from} until={session.until} />}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {facts?.canRead !== false && <Button variant="outline" size="sm" onClick={() => onRead(title)}>Open transcript</Button>}
            {onResume && claudeId && <Button variant="outline" size="sm" busy={resuming.busy} busyLabel="Resuming…" onClick={() => void resuming.run(claudeId)}>Resume session</Button>}
            {actionsFor?.(session).map(action => <Button key={action.key} variant="outline" size="sm" onClick={action.onClick}>{action.label}</Button>)}
          </div>
        </div>
      )}
    </div>
  )
}
