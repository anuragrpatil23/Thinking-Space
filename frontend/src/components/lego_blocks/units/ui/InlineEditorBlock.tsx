// The one place in the app where someone types a few words: a note on a
// number, a cell in a table, a field in a form, the words in a box on a board.
// It writes the way New Note writes — the same gliding caret in the person's
// accent, the same selection, the same dimmed `**` marks, the same undo — but
// in the page's own type, and with none of a note's machinery (saving, AI,
// slash menu). Enter and Esc mean what the caller says.
//
// Not for a whole note: that is `MarkdownRichEditorLazyBlock`. Not a form row
// with a label: `TextFieldBlock`/`TextAreaFieldBlock` wrap this one.
//
// CodeMirror loads on demand (docs/contracts/STARTUP-PERFORMANCE.md). Call
// `preloadInlineEditorBlock()` the moment someone shows they are about to type
// (a right-click, a hover, a double-click) so the box opens with the editor
// already there. Until it has loaded once, the box shows the text, still.
import { Suspense, forwardRef, lazy, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'

export interface InlineEditorBlockHandle {
  focus: () => void
  getValue: () => string
}

export interface InlineEditorBlockProps {
  value: string
  /** Every change, as typed. Leave out to read the text only on commit. */
  onChange?: (next: string) => void
  /** Enter (or Mod-Enter, see `submitOn`). Gets the text. */
  onCommit?: (value: string) => void
  /** Esc. */
  onCancel?: () => void
  /** Focus left the box; gets the text. For "click away saves". */
  onBlur?: (value: string) => void
  placeholder?: string
  /** Several lines. Off: one line, and a pasted paragraph becomes one line. */
  multiline?: boolean
  /** With `multiline`: `enter` (default) — Enter commits, Shift-Enter is a new
   *  line; `mod-enter` — Enter is a new line, Cmd/Ctrl-Enter commits. */
  submitOn?: 'enter' | 'mod-enter'
  autoFocus?: boolean
  /** With `autoFocus`: select what is there instead of putting the caret at the end. */
  selectOnFocus?: boolean
  disabled?: boolean
  /** Dim markdown marks as New Note does. On by default; off for plain values. */
  markdown?: boolean
  ariaLabel?: string
  /** Points at the label element (`FieldBlock` passes its own). */
  ariaLabelledBy?: string
  ariaInvalid?: boolean
  /** The on-screen keyboard to offer on a phone. */
  inputMode?: 'text' | 'email' | 'url'
  /** `field`: a quiet well, for a box in a popover or a form. `plain` (default):
   *  no chrome at all, for typing in place, in a cell or a board box. */
  surface?: 'plain' | 'field'
  className?: string
  style?: CSSProperties
}

let surfaceImport: Promise<typeof import('./InlineEditorSurfaceBlock')> | null = null
function loadSurface() {
  surfaceImport ??= import('./InlineEditorSurfaceBlock')
  return surfaceImport
}

/** Start loading the editor now, so the box that opens next has it ready. */
export function preloadInlineEditorBlock(): void {
  void loadSurface()
}

const InlineEditorSurfaceLazy = lazy(loadSurface)

const FIELD_CLASS =
  'rounded-[10px] border border-black/[0.06] bg-black/[0.02] px-3 py-2 transition-[border-color] focus-within:border-black/[0.14] dark:border-white/[0.06] dark:bg-white/[0.03] dark:focus-within:border-white/[0.16]'

export const InlineEditorBlock = forwardRef<InlineEditorBlockHandle, InlineEditorBlockProps>(function InlineEditorBlock(
  { surface = 'plain', className, ...props },
  ref,
) {
  const chrome = cn(surface === 'field' && FIELD_CLASS, props.disabled && 'opacity-60', className)
  return (
    <Suspense
      fallback={
        <div style={props.style} className={cn(chrome, 'whitespace-pre-wrap break-words', !props.value && 'text-muted-foreground/70')}>
          {props.value || props.placeholder || ' '}
        </div>
      }
    >
      <InlineEditorSurfaceLazy {...props} ref={ref} className={chrome} />
    </Suspense>
  )
})

export default InlineEditorBlock
