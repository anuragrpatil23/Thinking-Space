import { useEffect, useRef, useState } from 'react'
import { Info, MoreHorizontal, Tag } from 'lucide-react'

import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'

/** The … of New Note's title bar on a phone. The bar keeps what is reached for in
 *  the middle of a sentence; what one goes looking for is in here: the editor's own
 *  controls (it draws them into `onEditorSlot`), tags and metadata.
 *
 *  Hidden while closed, not taken away: without its place in here the editor would
 *  draw its controls over the text. */
export default function NotePhoneMenuBlock({ tagCount, onToggleTags, onToggleMetadata, onEditorSlot }: {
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
        <button
          type="button"
          onClick={() => {
            onToggleTags()
            setOpen(false)
          }}
          className={cn(
            'ltm-motion-fast inline-flex w-full items-center justify-start gap-2.5 rounded-lg px-3 py-2 text-reading leading-5 font-medium transition-colors hover:bg-muted hover:text-foreground',
            tagCount > 0 ? 'text-foreground' : 'text-muted-foreground',
          )}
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
          className="ltm-motion-fast inline-flex w-full items-center justify-start gap-2.5 rounded-lg px-3 py-2 text-reading leading-5 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Info className="h-3.5 w-3.5 shrink-0" />
          Metadata
        </button>
      </div>
    </>
  )
}
