import { forwardRef, useState, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'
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
// 16px on a touch screen: below that iOS zooms the page into the field.

export type ControlSizeBlock = 'sm' | 'md' | 'lg'

const SIZE_CLASS: Record<ControlSizeBlock, string> = {
  sm: 'h-7 px-2 text-label',
  md: 'h-8 px-2.5 text-body',
  lg: 'h-9 px-3 text-body',
}

/** What a field's frame looks like at rest, hovered, invalid and disabled. */
const FIELD_LOOK =
  'w-full min-w-0 rounded-control border border-input bg-background text-foreground caret-ring placeholder:text-muted-foreground/70 transition-[border-color,box-shadow] duration-150 hover:border-foreground/20 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive-vivid/60 [@media(pointer:coarse)]:text-base'

/** Focus on the field itself. */
export const FIELD_FOCUS_CLASS_BLOCK = 'outline-none focus:border-ring/70 focus:ring-[3px] focus:ring-ring/20 focus:hover:border-ring/70'

/** The same, for a frame that holds an editor or an input with icons beside it. */
export const FIELD_FRAME_CLASS_BLOCK = `${FIELD_LOOK} focus-within:border-ring/70 focus-within:ring-[3px] focus-within:ring-ring/20 focus-within:hover:border-ring/70`

/** A field's look, for a control the kit does not have (a frame of chips, a button that opens a picker). */
export const fieldClassBlock = (size: ControlSizeBlock = 'md'): string => cn(FIELD_LOOK, FIELD_FOCUS_CLASS_BLOCK, SIZE_CLASS[size])

/** An input with no frame of its own, inside one that is (FIELD_FRAME_CLASS_BLOCK) or in a title. */
const BARE_CLASS = 'min-w-0 border-0 bg-transparent p-0 text-inherit caret-ring outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed [@media(pointer:coarse)]:text-base'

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
  return <input ref={ref} type={type} className={cn(look, numeric, className)} {...props} />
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
 * A pick from a list that opens the system's own menu (themes/controls.css draws
 * the closed control and its arrow). For a menu drawn by the app, SelectFieldBlock.
 */
export const NativeSelectBlock = forwardRef<HTMLSelectElement, NativeSelectBlockProps>(function NativeSelectBlock(
  { controlSize = 'md', bare = false, className, ...props },
  ref,
) {
  return (
    <select
      ref={ref}
      className={cn(bare ? 'ltm-select-bare min-w-0 border-0 bg-transparent py-0 pl-0 text-inherit outline-none' : fieldClassBlock(controlSize), className)}
      {...props}
    />
  )
})

export interface PasswordInputBlockProps extends Omit<InputBlockProps, 'type' | 'bare'> {
  /** What the eye button says it does, for a screen reader: "Show key". */
  revealLabel?: string
}

/**
 * A key, token or password: hidden as dots, with an eye at the right edge to
 * see what was pasted (in a fixed-width face, where 0 and O differ). Nothing
 * offers to remember it or fill it in: an API key is not a sign-in, and a
 * password manager filling a stored password here would overwrite a key.
 */
export const PasswordInputBlock = forwardRef<HTMLInputElement, PasswordInputBlockProps>(function PasswordInputBlock(
  { controlSize = 'md', className, revealLabel = 'Show', disabled, ...props },
  ref,
) {
  const [shown, setShown] = useState(false)
  const Icon = shown ? EyeOff : Eye
  return (
    <span className={cn('relative block w-full', className)}>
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
        className={cn(fieldClassBlock(controlSize), 'pr-9', shown && 'font-mono tracking-normal')}
        {...props}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label={shown ? 'Hide' : revealLabel}
        aria-pressed={shown}
        // Keep the caret in the field while the eye is pressed.
        onMouseDown={event => event.preventDefault()}
        onClick={() => setShown(value => !value)}
        className="absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-r-control text-muted-foreground transition-colors hover:text-foreground active:opacity-60 disabled:pointer-events-none"
      >
        <Icon className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </span>
  )
})
