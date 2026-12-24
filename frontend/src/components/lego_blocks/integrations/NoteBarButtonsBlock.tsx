// Mood, tags and metadata on New Note's title bar: each a button and the popover
// it opens. On a phone (`phoneBar`, the bar itself) they have no
// button here, their rows in the … menu open them.

import { useRef, type RefObject } from 'react'
import { Tag } from 'lucide-react'

import MoodPickerBlock, { moodDotClassForLabelBlock } from '@/components/lego_blocks/integrations/MoodPickerBlock'
import NoteTagsPopoverBlock from '@/components/lego_blocks/integrations/NoteTagsPopoverBlock'
import InfoPanelToggleButtonBlock from '@/components/lego_blocks/units/InfoPanelToggleButtonBlock'
import { NoteBarTipBlock } from '@/components/lego_blocks/units/NoteBarTipBlock'
import { noteBarPopoverPlaceBlock } from '@/components/lego_blocks/units/noteBarPopoverPlaceBlock'
import { TextAreaBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'
import type { NoteContentMetaBlock } from '@/services/lego_blocks/units/noteComposerBlock'

type PhoneBar = RefObject<HTMLElement | null> | null

// Mood + tags. Both are icon-only, and both carry their own state as a
// colour: the smiley takes the quadrant colour of the first feeling picked,
// the tag icon fills in once anything is tagged. No word next to either — the
// icons say it, and the bar has better uses for the width. No count either:
// the point is a glance, and the number is in the room behind the button.
// A blob, not a face. Lucide's `Smile` is a stroked circle with two dots for
// eyes and at 16px it reads as unsettling rather than friendly (2026-07-31).
// The circle is also the same mark the picker uses for its four quadrants, so
// the button and the room behind it speak the same language.
export function NoteMoodButtonBlock({ emotions, onChange, open, onOpenChange, phoneBar }: {
  emotions: string[]
  onChange: (next: string[]) => void
  open: boolean
  onOpenChange: (open: boolean) => void
  phoneBar: PhoneBar
}) {
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const moodDotClass = moodDotClassForLabelBlock(emotions[0])
  return (
    <div>
      {!phoneBar && (
      <NoteBarTipBlock
        label={emotions.length > 0
          ? `Feeling ${emotions.join(', ')}`
          : 'How do you feel?'}
      >
        <Button
          ref={triggerRef}
          type="button"
          square
          size="sm"
          onClick={() => onOpenChange(!open)}
          aria-expanded={open}
          aria-label="Tag how you feel"
          className={cn(open && 'bg-foreground/[0.06]')}
        >
          <span
            className={cn(
              'ltm-motion-fast h-4 w-4 rounded-full transition-colors',
              // Hollow while unset — a filled grey circle looks like a mood you
              // did not choose rather than a mood you have not chosen.
              moodDotClass ?? 'border-2 border-muted-foreground/50',
            )}
          />
        </Button>
      </NoteBarTipBlock>
      )}
      {open && (
        <PopoverBlock {...noteBarPopoverPlaceBlock(triggerRef, phoneBar)} onClose={() => onOpenChange(false)} label="How do you feel?" scroll={false} className="rounded-xl">
          <MoodPickerBlock
            selected={emotions}
            onChange={onChange}
            onClose={() => onOpenChange(false)}
            autoFocusSearch={!phoneBar}
            // The panel hangs below the title bar, so a viewport-relative cap
            // overhangs the bottom of the screen by the bar's own height.
            maxHeightClassName={phoneBar
              ? 'max-h-[min(38rem,calc(100vh-7rem))]'
              : undefined}
          />
        </PopoverBlock>
      )}
    </div>
  )
}

export function NoteTagsButtonBlock({ tags, onChange, open, onOpenChange, phoneBar }: {
  tags: string[]
  onChange: (next: string[]) => void
  open: boolean
  onOpenChange: (open: boolean) => void
  phoneBar: PhoneBar
}) {
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  return (
    <div>
      {/* Phone: the trigger moves into the … menu and only the popover stays
          here, so it keeps hanging off the title bar rather than off a menu row
          that vanishes when you tap it (same split as metadata below). Losing
          the button is what buys the filename its centring — a 44pt target on
          each flank is more than a 390pt bar can spend (2026-08-01). */}
      {!phoneBar && (
      <NoteBarTipBlock
        label={tags.length > 0 ? tags.join(', ') : 'Add tags'}
      >
        <Button
          ref={triggerRef}
          type="button"
          square
          size="sm"
          onClick={() => onOpenChange(!open)}
          aria-expanded={open}
          aria-label="Add tags"
          className={cn(open && 'bg-foreground/[0.06]', (open || tags.length > 0) && 'text-foreground')}
        >
          <Tag className={cn(tags.length > 0 && 'fill-current')} />
        </Button>
      </NoteBarTipBlock>
      )}
      {open && (
        <PopoverBlock {...noteBarPopoverPlaceBlock(triggerRef, phoneBar)} onClose={() => onOpenChange(false)} label="Tags" className="rounded-xl">
          <NoteTagsPopoverBlock
            tags={tags}
            onChange={onChange}
            onClose={() => onOpenChange(false)}
          />
        </PopoverBlock>
      )}
    </div>
  )
}

/** Counts, and what will stand at the top of the file. To read only. */
export function NoteMetadataButtonBlock({ counts, yaml, open, onOpenChange, phoneBar }: {
  counts: NoteContentMetaBlock
  yaml: string
  open: boolean
  onOpenChange: (open: boolean) => void
  phoneBar: PhoneBar
}) {
  const triggerRef = useRef<HTMLDivElement | null>(null)
  return (
    <div>
      {/* On phone the (i) button lives in the … menu instead — only the panel
          itself renders here, still anchored to the title bar. */}
      {!phoneBar && (
        <NoteBarTipBlock label="Metadata & YAML">
          {/* Empty `title` so the shared button's native tooltip does not race
              the themed one. The block is used on other surfaces that have no
              TooltipProvider, so its default stays the native string. */}
          <div ref={triggerRef} className="flex">
            <InfoPanelToggleButtonBlock
              active={open}
              onToggle={() => onOpenChange(!open)}
              title=""
            />
          </div>
        </NoteBarTipBlock>
      )}
      {open && (
        <PopoverBlock {...noteBarPopoverPlaceBlock(triggerRef, phoneBar)} onClose={() => onOpenChange(false)} label="Metadata" width="24rem" className="space-y-2 rounded-xl p-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-label leading-4 text-muted-foreground">
            <span><strong className="text-foreground/70">{counts.lines}</strong> lines</span>
            <span><strong className="text-foreground/70">{counts.words}</strong> words</span>
            <span><strong className="text-foreground/70">{counts.headings}</strong> headings</span>
            <span>{counts.size}</span>
          </div>
          <div className="text-caption font-semibold text-muted-foreground/70">YAML metadata</div>
          <TextAreaBlock
            value={yaml}
            readOnly
            spellCheck={false}
            className="min-h-[8rem] w-full bg-muted/20 px-2.5 py-2 font-mono text-label leading-4"
            aria-label="YAML metadata preview"
          />
          <div className="text-caption text-muted-foreground">
            Preview only. Final metadata is generated on save.
          </div>
        </PopoverBlock>
      )}
    </div>
  )
}
