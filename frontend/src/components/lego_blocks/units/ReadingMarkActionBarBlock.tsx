import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Lightbulb, StickyNote } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import type { ReadingMarkColorChoiceBlock } from '@/components/lego_blocks/units/ReadingMarkSelectionBarBlock'
import InlineEditorBlock, { preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'

/* What tapping a mark offers: recolour it, put a note on it, copy it, delete
   it. Before this a mark was paint — once made it could not be touched, so a
   highlight dragged one word too far stayed that way.

   The same bar serves a highlight and a piece of Pencil ink; ink has no text
   to copy, and that is the only difference.

   The note is saved as it is typed (every change goes to `onNoteChange`), so
   there is no Save button and nothing to lose by tapping away. */

function isCoarsePointerBlock(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true
}

export default function ReadingMarkActionBarBlock({
  anchor,
  boundsTop,
  colors,
  colorKey,
  quote,
  note,
  onColor,
  onNoteChange,
  onCopy,
  onMakeThought,
  onDelete,
  onClose,
}: {
  /** Where the mark was tapped, in client coordinates. */
  anchor: { x: number; y: number }
  boundsTop: number
  colors: readonly ReadingMarkColorChoiceBlock[]
  colorKey: string
  /** Empty for ink that marks no words. */
  quote: string
  note: string
  onColor: (colorKey: string) => void
  onNoteChange: (note: string) => void
  onCopy?: () => void
  /** Turn the mark into a note. Omitted where that is not offered. */
  onMakeThought?: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const coarse = isCoarsePointerBlock()
  const target = coarse ? 44 : 32
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [noteOpen, setNoteOpen] = useState(note.length > 0)
  const [draft, setDraft] = useState(note)
  const noteEditorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  const [box, setBox] = useState<{ top: number; left: number } | null>(null)

  /* Measured rather than computed from constants: the bar grows when the note
     opens, and on an iPad the keyboard takes the bottom half of the screen. */
  useLayoutEffect(() => {
    const placeBlock = () => {
      const element = rootRef.current
      if (!element) return
      const viewport = window.visualViewport
      const viewTop = viewport?.offsetTop ?? 0
      const viewHeight = viewport?.height ?? window.innerHeight
      const { width, height } = element.getBoundingClientRect()
      const above = anchor.y - height - 14
      const below = anchor.y + 18
      let top = above > Math.max(boundsTop, viewTop) + 8 ? above : below
      top = Math.min(top, viewTop + viewHeight - height - 8)
      top = Math.max(top, viewTop + 8)
      const left = Math.max(8, Math.min(anchor.x - width / 2, window.innerWidth - width - 8))
      setBox((previous) => (previous && previous.top === top && previous.left === left ? previous : { top, left }))
    }
    placeBlock()
    const viewport = window.visualViewport
    viewport?.addEventListener('resize', placeBlock)
    viewport?.addEventListener('scroll', placeBlock)
    return () => {
      viewport?.removeEventListener('resize', placeBlock)
      viewport?.removeEventListener('scroll', placeBlock)
    }
  }, [anchor.x, anchor.y, boundsTop, noteOpen])

  useEffect(() => {
    const handlePointerDownBlock = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return
      onClose()
    }
    const handleKeyDownBlock = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', handlePointerDownBlock, true)
    document.addEventListener('keydown', handleKeyDownBlock)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownBlock, true)
      document.removeEventListener('keydown', handleKeyDownBlock)
    }
  }, [onClose])

  const iconButton = 'flex shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Mark"
      className="ltm-popover fixed z-[95] rounded-2xl"
      style={{
        top: box?.top ?? anchor.y,
        left: box?.left ?? anchor.x,
        visibility: box ? 'visible' : 'hidden',
        maxWidth: 'min(22rem, calc(100vw - 16px))',
      }}
    >
      <div className="flex items-center px-1" style={{ height: target + 8 }}>
        {colors.map((color) => (
          <button
            key={color.key}
            type="button"
            title={color.label}
            aria-label={color.label}
            aria-pressed={color.key === colorKey}
            onClick={() => onColor(color.key)}
            className="group flex shrink-0 items-center justify-center rounded-full"
            style={{ width: target, height: target }}
          >
            <span
              className="block rounded-full ring-1 ring-inset ring-black/15 transition-transform group-hover:scale-110 group-active:scale-95"
              style={{
                width: coarse ? 26 : 20,
                height: coarse ? 26 : 20,
                background: `rgb(${color.rgb.join(' ')})`,
                boxShadow: color.key === colorKey ? '0 0 0 2px var(--background), 0 0 0 3.5px currentColor' : undefined,
              }}
            />
          </button>
        ))}

        <div className="mx-0.5 h-5 w-px shrink-0 bg-border/70" />

        <button
          type="button"
          title="Note"
          aria-label="Note"
          aria-pressed={noteOpen}
          onClick={() => setNoteOpen((open) => !open)}
          className={`${iconButton} ${noteOpen ? 'bg-muted text-foreground' : ''}`}
          style={{ width: target, height: target }}
        >
          <StickyNote className="h-4 w-4" strokeWidth={1.75} />
        </button>
        {onCopy && (
          <button
            type="button"
            title="Copy"
            aria-label="Copy"
            onClick={onCopy}
            className={iconButton}
            style={{ width: target, height: target }}
          >
            <APP_ICONS.copy className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
        {onMakeThought && (
          <button
            type="button"
            title="Make a thought"
            aria-label="Make a thought"
            onClick={onMakeThought}
            className={iconButton}
            style={{ width: target, height: target }}
          >
            <Lightbulb className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
        <button
          type="button"
          title="Delete"
          aria-label="Delete"
          onClick={onDelete}
          className={`${iconButton} hover:text-destructive`}
          style={{ width: target, height: target }}
        >
          <APP_ICONS.delete className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      {noteOpen && (
        <div className="border-t border-border/60 p-2.5">
          {quote && (
            <p className="mb-2 line-clamp-2 border-l-2 border-border pl-2 text-xs text-muted-foreground">
              {quote}
            </p>
          )}
          {/* 16px: anything smaller and iOS zooms the page to the field. */}
          <div
            onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); noteEditorRef.current?.focus() } }}
            className="block w-full cursor-text rounded-lg bg-muted/60 px-2.5 py-2 text-base leading-snug text-foreground focus-within:bg-muted sm:text-sm"
          >
            <InlineEditorBlock
              ref={noteEditorRef}
              autoFocus={note.length === 0}
              value={draft}
              placeholder="Note"
              ariaLabel="Note"
              onChange={(next) => {
                setDraft(next)
                onNoteChange(next)
              }}
              multiline
              submitOn="mod-enter"
              style={{ minHeight: `${3 * 1.375}em` }}
            />
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
