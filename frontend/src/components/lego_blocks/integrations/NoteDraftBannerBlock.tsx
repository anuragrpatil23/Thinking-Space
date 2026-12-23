// Text of a session that ended badly, offered back. One slim line that lies on
// the page, in the space above its first line: it blocks nothing, moves nothing
// when it goes, and stays until the person chooses. On a phone, where it needs
// three lines, it stands above the page instead of on the text. Never hides or drops a draft by itself, not even one word
// (docs/contracts/DURABILITY.md).

import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { useDelayedDiscardBlock } from '@/components/lego_blocks/hooks/shared/useDelayedDiscardBlock'
import type { DraftsBesideFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteDraftRecoveryBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { noteDraftSummaryBlock } from '@/services/lego_blocks/units/noteDraftSummaryBlock'
import type { NoteDraftEntryBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'
import { cn } from '@/lib/utils'

/** As much of the text as a hover can show without filling the screen. */
const HOVER_CHARS = 600

function DraftRowBlock({ draft, changed, unsaved, discarded, phone, more, onRestore, onDiscard, onUndo }: {
  draft: NoteDraftEntryBlock
  /** Its file has been written since, with text the draft does not have */
  changed: boolean
  /** The part its file does not have */
  unsaved: string | null
  discarded: boolean
  phone: boolean
  /** On the first line, when there are others */
  more?: { count: number; open: boolean; toggle: () => void }
  onRestore: () => void
  onDiscard: () => void
  onUndo: () => void
}) {
  const { what, text, instead, size, place, typed } = noteDraftSummaryBlock(draft, new Date(), unsaved)
  const button = cn('ltm-motion-fast inline-flex shrink-0 items-center rounded-md transition-colors', FOCUS_RING_CLASS_BLOCK, phone ? 'h-11 px-4 text-title' : 'h-7 px-2.5 text-label')
  const quiet = 'text-muted-foreground hover:bg-muted hover:text-foreground'
  return (
    <div className={cn('flex items-center gap-x-3 text-body', phone ? cn('pl-4 pr-2', discarded ? 'h-14' : 'flex-wrap pb-1 pt-3') : 'h-10 pl-3 pr-1.5')}>
      <div className={cn('flex min-w-0 items-center gap-2', phone && !discarded && 'w-full')}>
        <RotateCcw className={cn('h-3.5 w-3.5 shrink-0', discarded ? 'text-muted-foreground' : 'text-warning')} />
        <p role="status" className="min-w-0 truncate text-muted-foreground" title={text.length > HOVER_CHARS ? `${text.slice(0, HOVER_CHARS).trimEnd()}…` : text || undefined}>
          <span className="font-medium text-foreground">{discarded ? 'Discarded' : what}:</span>{' '}
          {text ? <span className={cn(!discarded && 'text-foreground')}>“{text.slice(0, HOVER_CHARS)}”</span> : instead}
        </p>
      </div>
      {!discarded && (
        <p className={cn('flex min-w-0 gap-x-1 text-label tabular-nums text-muted-foreground', phone ? 'mt-0.5 w-full pl-[22px]' : 'shrink-0')}>
          {size && <span className="shrink-0">{size},</span>}
          {/* The path is the first to go where it is narrow */}
          <span title={place || undefined} className={cn('flex min-w-0', !phone && '[@container(max-width:840px)]:hidden')}>
            <span className={cn('truncate', !phone && 'max-w-[190px]')}>{place ? `for ${place}` : 'no place chosen yet'}</span>
            {typed && ','}
          </span>
          {typed && <span className="shrink-0">{typed}</span>}
        </p>
      )}
      {!discarded && changed && (
        <p title="The note has other text now. Restore keeps it, and puts these words below it." className={cn('text-label text-warning-strong', phone ? 'w-full pl-[22px]' : 'shrink-0')}>
          the note has changed since
        </p>
      )}
      <div className={cn('ml-auto flex shrink-0 items-center gap-1', phone && !discarded && 'mt-1')}>
        {more && (
          <button type="button" aria-expanded={more.open} onClick={more.toggle} className={cn(button, quiet)}>
            {more.open ? 'Only the newest' : `and ${more.count} more`}
          </button>
        )}
        {!discarded && <button key="restore" type="button" onClick={onRestore} className={cn(button, 'bg-primary font-medium text-primary-foreground hover:bg-primary/90')}>Restore</button>}
        {/* One button, so the keyboard stays on it: what was discarded is taken back in the same place */}
        <button key="other" type="button" onClick={discarded ? onUndo : onDiscard} className={cn(button, discarded ? 'font-medium text-foreground hover:bg-muted' : quiet)}>
          {discarded ? 'Undo' : 'Discard'}
        </button>
      </div>
    </div>
  )
}

export default function NoteDraftBannerBlock({ drafts, besideFile, phone, onRestore, onDiscard }: {
  /** Newest first */
  drafts: NoteDraftEntryBlock[]
  besideFile?: DraftsBesideFileBlock
  phone: boolean
  onRestore: (draft: NoteDraftEntryBlock) => void
  /** Deletes the draft. Called once the time to undo has passed, or the person has left the page. */
  onDiscard: (id: string) => void
}) {
  const { discarded, discard, undo } = useDelayedDiscardBlock(onDiscard, useRouteActivityBlock())
  const [open, setOpen] = useState(false)
  if (drafts.length === 0) return null
  const shown = open ? drafts : drafts.slice(0, 1)
  return (
    <section aria-label="Unsaved notes" className={phone ? 'shrink-0 bg-card px-3 pb-1 dark:bg-background' : 'pointer-events-none absolute inset-x-0 top-2 z-10 px-4 [container-type:inline-size]'}>
      <div className={cn('ltm-animate-fade-in pointer-events-auto mx-auto max-w-[min(100%,860px)] divide-y divide-border overflow-hidden rounded-lg border border-border bg-popover shadow-lift', phone ? 'w-full' : 'w-fit')}>
        {shown.map((draft, index) => (
          <DraftRowBlock
            key={draft.id}
            draft={draft}
            changed={besideFile?.get(draft.id)?.changedSince ?? false}
            unsaved={besideFile?.get(draft.id)?.unsaved ?? null}
            discarded={discarded.has(draft.id)}
            phone={phone}
            more={index === 0 && drafts.length > 1 ? { count: drafts.length - 1, open, toggle: () => setOpen(was => !was) } : undefined}
            onRestore={() => onRestore(draft)}
            onDiscard={() => discard(draft.id)}
            onUndo={() => undo(draft.id)}
          />
        ))}
      </div>
    </section>
  )
}
