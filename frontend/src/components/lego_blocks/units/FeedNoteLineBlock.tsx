import { Check, X } from 'lucide-react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'
import { removeFeedNoteOrch, setFeedNoteDoneOrch } from '@/services/orchestrators/feedNotesOrch'
import type { FeedNoteBlock } from '@/services/lego_blocks/units/feedNoteBlock'

/** "Q" or "C": which kind of note, at a glance. */
export function FeedNoteKindBadgeBlock({ kind, className }: { kind: 'question' | 'comment'; className?: string }) {
  return (
    <span
      title={kind === 'question' ? 'Question' : 'Comment'}
      className={cn(
        'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-micro font-bold leading-none',
        kind === 'question' ? 'bg-tone-violet-vivid/15 text-tone-violet' : 'bg-info-vivid/15 text-link',
        className,
      )}
    >
      {kind === 'question' ? 'Q' : 'C'}
    </span>
  )
}

/**
 * One question or comment: its badge and text, with "Understood" (questions)
 * and × on hover. Clicks stay on the line, so a row around it does not open.
 */
export function FeedNoteLineBlock({ note, className }: { note: FeedNoteBlock; className?: string }) {
  if (note.kind !== 'question' && note.kind !== 'comment') return null
  return (
    <div className={cn('group/note flex items-start gap-2 leading-snug', className)}>
      <FeedNoteKindBadgeBlock kind={note.kind} className="mt-[1px]" />
      <span className={cn('min-w-0 flex-1', note.done && 'text-muted-foreground/70 line-through')}>{note.text}</span>
      {/* The buttons are taller than the line: they reach past it, so a row is no higher for having them. */}
      <span className="-my-1 flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover/note:opacity-100">
        {note.kind === 'question' && (
          <Button
            type="button"
            onClick={(event) => { event.stopPropagation(); void setFeedNoteDoneOrch(note.id, !note.done) }}
            title={note.done ? 'Open again' : 'Understood'}
            variant="outline" size="sm"
          >
            <Check /> {note.done ? 'Reopen' : 'Understood'}
          </Button>
        )}
        <IconButtonBlock icon={X} label="Remove" size="sm" onClick={(event) => { event.stopPropagation(); void removeFeedNoteOrch(note.id) }} />
      </span>
    </div>
  )
}
