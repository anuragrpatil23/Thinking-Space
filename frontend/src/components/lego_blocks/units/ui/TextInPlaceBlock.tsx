import { cn } from '@/lib/utils'
import LightMarkdownTextBlock from '@/components/lego_blocks/units/LightMarkdownTextBlock'
import { InlineEditorBlock, preloadInlineEditorBlock } from './InlineEditorBlock'

/**
 * Text that is read, and written over where it stands: a click puts the caret
 * in it, and nothing around it moves. The page keeps the draft, so that it can
 * outlive the page or a save that failed.
 */
export function TextInPlaceBlock({ value, draft, onDraft, onCommit, label, placeholder, disabled, className }: {
  value: string
  /** What is being written; null while it is read. */
  draft: string | null
  onDraft: (draft: string | null) => void
  /** Cmd-Enter, or a click elsewhere. The page sets the draft back to null once it is saved. */
  onCommit: (text: string) => void
  /** What the text is, for a screen reader. */
  label: string
  /** Read and written over while there is no text. */
  placeholder?: string
  disabled?: boolean
  /** Its type (size, leading, colour), the same for both. */
  className?: string
}) {
  // One box for both, so that the words stand on the same spot either way.
  const box = cn('-mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-1 text-left', className)
  if (draft !== null) {
    return (
      <div className={cn(box, 'bg-foreground/[0.04]')}>
        <InlineEditorBlock value={draft} onChange={onDraft} multiline submitOn="mod-enter" autoFocus disabled={disabled} ariaLabel={label} placeholder={placeholder} onCommit={onCommit} onBlur={onCommit} onCancel={() => onDraft(null)} />
      </div>
    )
  }
  return (
    // The words themselves are the button; no kit button reads as text.
    <button type="button" title="Click to write" onPointerEnter={preloadInlineEditorBlock} onFocus={preloadInlineEditorBlock} onClick={() => onDraft(value)} className={cn(box, 'cursor-text outline-none transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring')}>
      {value ? <LightMarkdownTextBlock text={value} /> : <span className="text-muted-foreground/70">{placeholder}</span>}
    </button>
  )
}
