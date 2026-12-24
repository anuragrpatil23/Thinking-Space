import { useEffect, useRef, useState } from 'react'
import { Info, MoreHorizontal, Tag } from 'lucide-react'

import { moodDotClassForLabelBlock } from '@/components/lego_blocks/integrations/MoodPickerBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'

const ROW = 'ltm-motion-fast inline-flex w-full items-center justify-start gap-2.5 rounded-lg px-3 py-2 text-left text-reading leading-5 font-medium transition-colors hover:bg-muted hover:text-foreground [@media(pointer:coarse)]:min-h-11'

/** The … of New Note's title bar on a phone. The bar keeps what is reached for in
 *  the middle of a sentence; what one goes looking for is in here: the editor's own
 *  controls (it draws them into `onEditorSlot`), mood, tags and metadata.
 *
 *  Hidden while closed, not taken away: without its place in here the editor would
 *  draw its controls over the text. */
export default function NotePhoneMenuBlock({ emotions, onToggleMood, tagCount, onToggleTags, onToggleMetadata, onEditorSlot }: {
  emotions: string[]
  /** Not for a to-do: it has no mood. */
  onToggleMood?: () => void
  tagCount: number
  onToggleTags: () => void
  onToggleMetadata: () => void
  onEditorSlot: (slot: HTMLDivElement | null) => void
}) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        square
        size="lg"
        onClick={() => setOpen(now => !now)}
        aria-expanded={open}
        aria-label="More note controls"
        className={cn(open && 'bg-foreground/[0.06] text-foreground')}
      >
        <MoreHorizontal />
      </Button>
      <div
        ref={menuRef}
        className={cn(
          'ltm-popover absolute right-2 top-full z-50 mt-1.5 w-[min(15rem,calc(100vw-2rem))] rounded-xl p-1',
          !open && 'hidden',
        )}
      >
        {/* Any control in here acts and dismisses — each one opens a panel that
            wants the screen the menu is sitting on. */}
        <div
          ref={onEditorSlot}
          className="w-full"
          onClick={() => setOpen(false)}
        />
        {onToggleMood && (
          <button
            type="button"
            onClick={() => {
              onToggleMood()
              setOpen(false)
            }}
            className={cn(ROW, emotions.length > 0 ? 'text-foreground' : 'text-muted-foreground')}
          >
            <span className={cn('h-3.5 w-3.5 shrink-0 rounded-full', moodDotClassForLabelBlock(emotions[0]) ?? 'border-2 border-current')} />
            <span className="truncate">{emotions.length > 0 ? `Mood · ${emotions.join(', ')}` : 'Mood'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onToggleTags()
            setOpen(false)
          }}
          className={cn(ROW, tagCount > 0 ? 'text-foreground' : 'text-muted-foreground')}
        >
          <Tag className={cn('h-3.5 w-3.5 shrink-0', tagCount > 0 && 'fill-current')} />
          {/* The count is what the bar's icon could only imply. A menu row has
              the width to just say it. */}
          {tagCount > 0 ? `Tags · ${tagCount}` : 'Tags'}
        </button>
        <button
          type="button"
          onClick={() => {
            onToggleMetadata()
            setOpen(false)
          }}
          className={cn(ROW, 'text-muted-foreground')}
        >
          <Info className="h-3.5 w-3.5 shrink-0" />
          Metadata
        </button>
      </div>
    </>
  )
}
