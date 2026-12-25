import { forwardRef, useCallback, useImperativeHandle, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { SelectMenuBlock, systemPicksBlock } from '@/components/lego_blocks/units/ui/SelectMenuBlock'
import { cn } from '@/lib/utils'

// The bare controls: every <input>, <textarea> and <select> in the app is one
// of these (tests/plainControls.test.ts keeps it so). They take the element's
// own props and only add the look, so a screen moves to them without a change
// in what it does. FieldsBlock wraps them with a label and a hint.
//
// The look is the Mac's: a white field with a hairline, a slightly firmer edge
// on hover, and on focus the accent's border with a soft halo (also after a
// click: a field shows where the typing goes). A checkbox, radio, slider and
// colour well are drawn by themes/controls.css, never by the browser. Text is
// 16px on a touch screen: below that iOS zooms the page into the field. There
// the md and lg fields are also 44pt tall.

export type ControlSizeBlock = 'sm' | 'md' | 'lg'

const SIZE_CLASS: Record<ControlSizeBlock, string> = {
  sm: 'h-7 px-2 text-label',
  md: 'h-8 px-2.5 text-body [@media(pointer:coarse)]:min-h-11',
  lg: 'h-9 px-3 text-body [@media(pointer:coarse)]:min-h-11',
}

/** What a field's frame looks like at rest, hovered, invalid and disabled. */
const FIELD_LOOK =
  'min-w-0 rounded-control border border-input bg-control text-foreground caret-ring placeholder:text-muted-foreground/70 transition-[border-color,box-shadow] duration-150 hover:border-foreground/20 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive-vivid/60 aria-[invalid=true]:hover:border-destructive-vivid/60 [@media(pointer:coarse)]:text-lead [@media(pointer:coarse)]:leading-6'

/** Focus on the field itself. */
export const FIELD_FOCUS_CLASS_BLOCK = 'outline-none focus:border-ring/70 focus:ring-[3px] focus:ring-ring/20 focus:hover:border-ring/70'

/** The same, for a frame that holds an editor or an input with icons beside it. */
export const FIELD_FRAME_CLASS_BLOCK = `${FIELD_LOOK} w-full focus-within:border-ring/70 focus-within:ring-[3px] focus-within:ring-ring/20 focus-within:hover:border-ring/70`

/** A field's look, for a control the kit does not have (a frame of chips, a button that opens a picker). */
export const fieldClassBlock = (size: ControlSizeBlock = 'md'): string => cn(FIELD_LOOK, FIELD_FOCUS_CLASS_BLOCK, SIZE_CLASS[size])

/** An input with no frame of its own, inside one that is (FIELD_FRAME_CLASS_BLOCK) or in a title. */
const BARE_CLASS = 'min-w-0 border-0 bg-transparent p-0 text-inherit caret-ring outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed [@media(pointer:coarse)]:text-lead [@media(pointer:coarse)]:leading-6'

const DRAWN_CLASS: Partial<Record<string, string>> = {
  checkbox: 'ltm-check',
  radio: 'ltm-radio',
  range: 'ltm-range',
  color: 'ltm-color',
}

export interface InputBlockProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** sm 28px, md 32px (the default), lg 36px, the height of a form's fields. */
  controlSize?: ControlSizeBlock
  /** No frame: the input sits in a frame of its own or is the text of a title. */
  bare?: boolean
}

/**
 * A one-line field, or a checkbox, radio, slider or colour well when `type` says
 * so (drawn in themes/controls.css). A file input stays the browser's: keep it
 * hidden behind a button (FileDropBlock).
 */
export const InputBlock = forwardRef<HTMLInputElement, InputBlockProps>(function InputBlock(
  { controlSize = 'md', bare = false, className, type = 'text', ...props },
  ref,
) {
  const drawn = DRAWN_CLASS[type]
  const look = drawn ?? (type === 'file' || type === 'hidden' ? '' : bare ? BARE_CLASS : fieldClassBlock(controlSize))
  const numeric = type === 'number' ? 'tabular-nums' : ''
  // data-caret: its caret is the gliding one, where its place can be known (nativeCaretBlock.ts).
  return <input ref={ref} data-caret="" type={type} className={cn(look, numeric, className)} {...props} />
})

export interface TextAreaBlockProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  bare?: boolean
}

/** Several lines. No drag handle in the corner: give it `rows`, or let the screen size it. */
export const TextAreaBlock = forwardRef<HTMLTextAreaElement, TextAreaBlockProps>(function TextAreaBlock(
  { bare = false, className, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      data-caret=""
      className={cn('resize-none', bare ? BARE_CLASS : cn(FIELD_LOOK, FIELD_FOCUS_CLASS_BLOCK, 'px-3 py-2 text-body leading-relaxed'), className)}
      {...props}
    />
  )
})

export interface NativeSelectBlockProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  controlSize?: ControlSizeBlock
  /** Words only, no frame, for a choice inside a sentence or a toolbar. */
  bare?: boolean
}

/**
 * A pick from a list: a real <select> (themes/controls.css draws it and its arrow) whose list is
 * the app's own menu (SelectMenuBlock), never the system's see-through one. On the iPhone and
 * the iPad it opens the system's wheel. A long list has a line to find in it.
 */
export const NativeSelectBlock = forwardRef<HTMLSelectElement, NativeSelectBlockProps>(function NativeSelectBlock(
  { controlSize = 'md', bare = false, className, children, onMouseDown, onKeyDown, ...props },
  ref,
) {
  const own = useRef<HTMLSelectElement | null>(null)
  const keys = useRef<((event: KeyboardEvent) => void) | null>(null)
  const [open, setOpen] = useState(false)
  const [mark, setMark] = useState<{ list: string; row?: string } | null>(null)
  useImperativeHandle(ref, () => own.current as HTMLSelectElement, [])
  const close = useCallback(() => { setOpen(false); setMark(null) }, [])
  const onMark = useCallback((list: string, row: string | undefined) => setMark({ list, row }), [])
  const opens = open && !props.disabled
  return (
    <>
      <select
        ref={own}
        className={cn(bare ? 'ltm-select-bare min-w-0 border-0 bg-transparent py-0 pl-0 text-inherit outline-none' : cn(fieldClassBlock(controlSize), 'aria-expanded:border-ring/70 aria-expanded:ring-[3px] aria-expanded:ring-ring/20'), className)}
        {...props}
        aria-expanded={opens}
        aria-controls={mark?.list}
        aria-activedescendant={mark?.row}
        // Kept from the browser, a press or a key opens nothing of its own
        onMouseDown={(event) => {
          onMouseDown?.(event)
          if (event.button !== 0 || event.defaultPrevented || props.multiple || systemPicksBlock()) return
          event.preventDefault()
          event.currentTarget.focus({ preventScroll: true })
          if (opens) close()
          else setOpen(true)
        }}
        onKeyDown={(event) => {
          if (opens) { keys.current?.(event); return }
          onKeyDown?.(event)
          const asks = ['ArrowDown', 'ArrowUp', ' ', 'F4'].includes(event.key) && !event.metaKey && !event.ctrlKey
          if (!asks || event.defaultPrevented || props.multiple || systemPicksBlock()) return
          event.preventDefault()
          setOpen(true)
        }}
      >
        {children}
      </select>
      {opens && <SelectMenuBlock select={own} options={children} keys={keys} onMark={onMark} onClose={close} />}
    </>
  )
})

export interface PasswordInputBlockProps extends Omit<InputBlockProps, 'type' | 'bare'> {
  /** What the eye button says it does, for a screen reader: "Show key". */
  revealLabel?: string
  /** Shows a Paste button in the field; called with what the clipboard holds, trimmed. */
  onPasteText?: (text: string) => void
}

/**
 * A key, token or password, in a fixed-width face (0 and O, l and 1 differ):
 * dots until the eye is pressed, and a Paste button when `onPasteText` is
 * given. Nothing offers to remember it or fill it in: an API key is not a
 * sign-in, and a password manager filling a stored password here would
 * overwrite a key. `aria-invalid` gives the red edge; the message goes under
 * it (FieldBlock's `error`).
 */
export const PasswordInputBlock = forwardRef<HTMLInputElement, PasswordInputBlockProps>(function PasswordInputBlock(
  { controlSize = 'md', className, revealLabel = 'Show', onPasteText, disabled, 'aria-invalid': invalid, ...props },
  ref,
) {
  const [shown, setShown] = useState(false)
  const Icon = shown ? EyeOff : Eye
  const canPaste = Boolean(onPasteText) && typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.readText)
  const tool = 'flex h-6 shrink-0 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-border disabled:pointer-events-none [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:min-w-9'
  return (
    <span
      aria-invalid={invalid}
      className={cn(FIELD_FRAME_CLASS_BLOCK, SIZE_CLASS[controlSize], 'flex items-center gap-1 pr-1 font-mono aria-[invalid=true]:ring-[3px] aria-[invalid=true]:ring-destructive-vivid/15', disabled && 'cursor-not-allowed opacity-50', className)}
    >
      <input
        ref={ref}
        type={shown ? 'text' : 'password'}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        data-1p-ignore=""
        data-lpignore="true"
        data-bwignore=""
        data-form-type="other"
        disabled={disabled}
        aria-invalid={invalid}
        className={cn(BARE_CLASS, 'h-full flex-1 font-mono tracking-[0.02em]', !shown && '[&:not(:placeholder-shown)]:tracking-[0.12em]')}
        {...props}
      />
      {canPaste && (
        <button
          type="button"
          disabled={disabled}
          onMouseDown={event => event.preventDefault()}
          onClick={() => { void navigator.clipboard.readText().then(text => onPasteText?.(text.trim()), () => {}) }}
          className={cn(tool, 'bg-muted/70 px-2 font-sans text-label font-medium')}
        >
          Paste
        </button>
      )}
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label={shown ? 'Hide' : revealLabel}
        aria-pressed={shown}
        // Keep the caret in the field while the eye is pressed.
        onMouseDown={event => event.preventDefault()}
        onClick={() => setShown(value => !value)}
        className={cn(tool, 'w-7')}
      >
        <Icon className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </span>
  )
})
