import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { Check } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { FIELD_FRAME_CLASS_BLOCK, InputBlock, NativeSelectBlock, PasswordInputBlock, fieldClassBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import type { UseTabSecretBlock } from '@/components/lego_blocks/hooks/useTabSecretBlock'
import { readTabNumberBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { cn } from '@/lib/utils'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

// Everything a person types or picks. Each field is a label, the control, and
// one line under it (a hint, or the error in its place). `onChange` always
// hands back the value itself, never a browser event.
//
// Text is 16px on a phone: below that iOS zooms the page on focus.
//
// The two text fields type through `InlineEditorBlock`, so a form in any tab
// writes with the New Note caret and selection; the other controls stay native.

// The look is ControlsBlock's, at a form's height (lg, 36px).
const CONTROL_CLASS = cn(fieldClassBlock('lg'), 'w-full')

interface FieldChromeProps {
  label?: string
  /** One quiet line under the control. */
  hint?: ReactNode
  /** Replaces the hint, in red, when the value is not acceptable. */
  error?: string | null
  className?: string
}

/** The control's frame for a text field: the same box as CONTROL_CLASS, lit
 *  while anything inside it has focus (the editor is not an <input>). */
const TEXT_CONTROL_CLASS = `${FIELD_FRAME_CLASS_BLOCK} cursor-text px-3 text-body`

/** The label-control-hint wrapper. Use it directly only around a control the kit does not have. */
export function FieldBlock({ label, hint, error, htmlFor, labelId, onLabelClick, className, children }: FieldChromeProps & {
  htmlFor?: string
  /** For a control that is not a form element: the label's id, for `aria-labelledby`. */
  labelId?: string
  /** For a control that is not a form element: clicking the label focuses it. */
  onLabelClick?: () => void
  children: ReactNode
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && <label id={labelId} htmlFor={htmlFor} onClick={onLabelClick} className="text-label font-medium text-foreground">{label}</label>}
      {children}
      {error ? <p className="text-label leading-snug text-destructive">{error}</p>
        : hint ? <p className="text-label leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export function TextFieldBlock({
  value,
  onChange,
  placeholder,
  autoFocus,
  onEnter,
  disabled,
  type = 'text',
  ...chrome
}: FieldChromeProps & {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  autoFocus?: boolean
  /** Enter in the field, for a one-line "type and add". Inside a FormBlock leave it out: Enter submits. */
  onEnter?: () => void
  disabled?: boolean
  type?: 'text' | 'email' | 'url'
}) {
  const labelId = useId()
  const frameRef = useRef<HTMLDivElement | null>(null)
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <FieldBlock {...chrome} labelId={labelId} onLabelClick={() => editorRef.current?.focus()}>
      <div
        ref={frameRef}
        onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
        className={cn(TEXT_CONTROL_CLASS, 'flex h-9 [@media(pointer:coarse)]:min-h-11 items-center', disabled && 'opacity-50', chrome.error && 'border-destructive-vivid/60')}
      >
        <InlineEditorBlock
          ref={editorRef}
          className="min-w-0 flex-1 overflow-hidden"
          value={value}
          onChange={onChange}
          // Enter: the field's own action, or submit the form it is in (an
          // <input> did that by itself; the editor has to ask).
          onCommit={() => { if (onEnter) onEnter(); else frameRef.current?.closest('form')?.requestSubmit() }}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={disabled}
          markdown={false}
          inputMode={type}
          ariaLabelledBy={chrome.label ? labelId : undefined}
          ariaLabel={chrome.label ? undefined : placeholder}
          ariaInvalid={Boolean(chrome.error)}
        />
      </div>
    </FieldBlock>
  )
}

/** Several lines of text. Grows with what is typed, up to `maxRows`; Cmd/Ctrl-Enter submits the form it is in. */
export function TextAreaFieldBlock({
  value,
  onChange,
  placeholder,
  rows = 3,
  maxRows = 12,
  disabled,
  autoFocus,
  ...chrome
}: FieldChromeProps & {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  rows?: number
  maxRows?: number
  disabled?: boolean
  autoFocus?: boolean
}) {
  const labelId = useId()
  const frameRef = useRef<HTMLDivElement | null>(null)
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <FieldBlock {...chrome} labelId={labelId} onLabelClick={() => editorRef.current?.focus()}>
      <div
        ref={frameRef}
        onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
        style={{ minHeight: `calc(${rows} * 1.625em + 1rem)`, maxHeight: `calc(${maxRows} * 1.625em + 1rem)` }}
        className={cn(TEXT_CONTROL_CLASS, 'overflow-y-auto py-2 leading-relaxed', disabled && 'opacity-50', chrome.error && 'border-destructive-vivid/60')}
      >
        <InlineEditorBlock
          ref={editorRef}
          autoFocus={autoFocus}
          value={value}
          onChange={onChange}
          onCommit={() => frameRef.current?.closest('form')?.requestSubmit()}
          multiline
          submitOn="mod-enter"
          placeholder={placeholder}
          disabled={disabled}
          ariaLabelledBy={chrome.label ? labelId : undefined}
          ariaLabel={chrome.label ? undefined : placeholder}
          ariaInvalid={Boolean(chrome.error)}
        />
      </div>
    </FieldBlock>
  )
}

/** A number, or nothing. `onChange` gives `null` when the field is cleared. */
export function NumberFieldBlock({
  value,
  onChange,
  placeholder,
  min,
  max,
  step,
  unit,
  disabled,
  ...chrome
}: FieldChromeProps & {
  value: number | null
  onChange: (next: number | null) => void
  placeholder?: string
  min?: number
  max?: number
  step?: number
  /** Shown inside the field's right edge: "kg", "$", "pages". */
  unit?: string
  disabled?: boolean
}) {
  const id = useId()
  // What is being typed ("1.", "-") is not always a number yet, so the text is kept beside the value.
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? (value === null ? '' : String(value))
  const settle = () => {
    setDraft(null)
    if (value === null) return
    // Through its digits: 701 * 0.1 is 70.10000000000001.
    const stepped = step ? Number((Math.round(value / step) * step).toPrecision(15)) : value
    const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, stepped))
    if (clamped !== value) onChange(clamped)
  }
  return (
    <FieldBlock {...chrome} htmlFor={id}>
      <div className="relative">
        <InputBlock
          id={id}
          type="text"
          inputMode="decimal"
          value={shown}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={Boolean(chrome.error)}
          onChange={(event) => {
            const text = event.target.value
            if (!/^-?[\d.,]*$/.test(text)) return
            setDraft(text)
            onChange(readTabNumberBlock(text))
          }}
          onBlur={settle}
          // Enter sends the form while the caret is still here: what is sent is what leaving would keep.
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) settle() }}
          controlSize="lg"
          className={cn('w-full tabular-nums', unit && 'pr-12')}
        />
        {unit && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-label text-muted-foreground">{unit}</span>}
      </div>
    </FieldBlock>
  )
}

/** A day, as the `YYYY-MM-DD` a `date` field stores, or `null`. */
export function DateFieldBlock({
  value,
  onChange,
  min,
  max,
  disabled,
  ariaLabel,
  ...chrome
}: FieldChromeProps & {
  value: string | null
  onChange: (next: string | null) => void
  min?: string
  max?: string
  disabled?: boolean
  /** Its name for a screen reader where no `label` is drawn (a day in a ComposerBlock's bottom row). */
  ariaLabel?: string
}) {
  const id = useId()
  return (
    <FieldBlock {...chrome} htmlFor={id}>
      <InputBlock
        id={id}
        type="date"
        aria-label={ariaLabel}
        value={value ?? ''}
        min={min}
        max={max}
        disabled={disabled}
        aria-invalid={Boolean(chrome.error)}
        onChange={event => onChange(event.target.value || null)}
        controlSize="lg"
        className={cn('w-full', !value && 'text-muted-foreground')}
      />
    </FieldBlock>
  )
}

export interface SelectOptionBlock<V extends string = string> {
  value: V
  label: string
}

/** Pick one of a fixed handful. For two or three choices that are always visible, a WorkspaceSegmentedBlock reads faster. */
export function SelectFieldBlock<V extends string>({
  value,
  onChange,
  options,
  placeholder = 'Choose…',
  disabled,
  ...chrome
}: FieldChromeProps & {
  value: V | null
  onChange: (next: V) => void
  /** Plain strings are shown as they are; give `{ value, label }` to show something friendlier. */
  options: ReadonlyArray<V | SelectOptionBlock<V>>
  placeholder?: string
  disabled?: boolean
}) {
  const id = useId()
  const normalized = options.map(option => (typeof option === 'string' ? { value: option, label: option } : option))
  const chosen = normalized.some(option => option.value === value)
  return (
    <FieldBlock {...chrome} htmlFor={id}>
      <NativeSelectBlock
        id={id}
        controlSize="lg"
        value={value ?? ''}
        onChange={event => onChange(event.target.value as V)}
        disabled={disabled}
        aria-label={chrome.label ? undefined : placeholder}
        aria-invalid={Boolean(chrome.error)}
        className={cn('w-full', !chosen && 'text-muted-foreground')}
      >
        {/* Nothing chosen yet, or one that is not offered: without this the first would look chosen. */}
        {!chosen && <option value={value ?? ''} disabled hidden>{placeholder}</option>}
        {normalized.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </NativeSelectBlock>
    </FieldBlock>
  )
}

/** On or off, with the label on the left and the switch on the right. The whole row is the target. */
export function SwitchFieldBlock({
  label,
  description,
  checked,
  onChange,
  disabled,
  className,
}: {
  label: string
  description?: ReactNode
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  className?: string
}) {
  const id = useId()
  return (
    <label htmlFor={id} className={cn('flex items-center justify-between gap-4', disabled && 'cursor-default opacity-60', className)}>
      <span className="min-w-0">
        <span className="block text-body font-medium leading-tight text-foreground">{label}</span>
        {description && <span className="mt-0.5 block text-label leading-snug text-muted-foreground">{description}</span>}
      </span>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </label>
  )
}

/** A tick box. With no `label` it is the bare box, for the start of a list row; then `ariaLabel` is required. */
export function CheckboxBlock({
  checked,
  onChange,
  label,
  ariaLabel,
  disabled,
  className,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label?: ReactNode
  ariaLabel?: string
  disabled?: boolean
  className?: string
}) {
  const words = useId()
  const box = (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label ? undefined : ariaLabel} aria-labelledby={label ? words : undefined}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation()
        onChange(!checked)
      }}
      className={cn(
        'relative flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-[background-color,border-color,filter] duration-150 before:absolute before:-inset-2.5 before:content-[\'\'] [@media(pointer:coarse)]:before:-inset-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:brightness-90 disabled:opacity-45',
        checked ? 'border-control-on bg-control-on text-white' : 'border-foreground/30 bg-control hover:border-foreground/50',
      )}
    >
      {checked && <Check className="h-2.5 w-2.5" strokeWidth={3.5} />}
    </button>
  )
  if (!label) return <span className={className}>{box}</span>
  return (
    <span className={cn('inline-flex items-center gap-2.5 text-body text-foreground', className)}>
      {box}
      <span id={words} onClick={() => !disabled && onChange(!checked)}>{label}</span>
    </span>
  )
}

/** The find-in-this-page box for a page's toolbar. It filters as the person types; there is no submit. */
export function SearchFieldBlock({
  value,
  onChange,
  placeholder = 'Search',
  className,
  autoFocus,
  list,
}: {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  className?: string
  autoFocus?: boolean
  /** The list under the field that the arrow keys move in, and its marked row: what a screen reader says while typing goes on. */
  list?: { id: string; markedId?: string }
}) {
  return (
    // A width of the caller's own is not held to the usual one: 340 was asked for, and the words in it were cut off.
    // On a phone it is as wide as what stands under it
    <div className={cn('relative w-full', /(^|\s)w-/.test(className ?? '') ? 'max-w-full' : 'sm:max-w-[280px]', className)}>
      <APP_ICONS.search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <InputBlock
        type="search"
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        {...(list && { role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': true, 'aria-controls': list.id, 'aria-activedescendant': list.markedId })}
        onChange={event => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) {
            event.stopPropagation()
            onChange('')
          }
        }}
        className="w-full pl-8 pr-8"
      />
      {value && (
        <IconButtonBlock size="sm" icon={APP_ICONS.close} label="Clear search" className="absolute right-0.5 top-1/2 -translate-y-1/2" onClick={() => onChange('')} />
      )}
    </div>
  )
}

/** A handful of short labels. Enter or a comma adds one; Backspace in the empty box takes the last one off. */
export function TagsFieldBlock({
  value,
  onChange,
  placeholder = 'Add a tag',
  suggestions = [],
  ...chrome
}: FieldChromeProps & {
  value: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  /** Tags used elsewhere, offered while typing so the same idea is spelled the same way. */
  suggestions?: string[]
}) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)
  const add = (raw: string) => {
    setDraft('')
    // "oak, pine" pasted is two: a comma ends a tag, wherever it came from.
    const next = raw.split(',').map(tag => tag.trim()).reduce((tags, tag) => (tag && !tags.some(existing => existing.toLowerCase() === tag.toLowerCase()) ? [...tags, tag] : tags), value)
    if (next !== value) onChange(next)
  }
  const offered = draft.trim()
    ? suggestions.filter(tag => tag.toLowerCase().startsWith(draft.trim().toLowerCase()) && !value.includes(tag)).slice(0, 5)
    : []
  return (
    <FieldBlock {...chrome} htmlFor={id}>
      <div
        className={cn(FIELD_FRAME_CLASS_BLOCK, 'flex min-h-9 [@media(pointer:coarse)]:min-h-11 cursor-text flex-wrap items-center gap-1.5 px-2 py-1.5 text-body')}
        onClick={() => inputRef.current?.focus()}
      >
        {value.map(tag => (
          <ChipBlock key={tag} size="sm" onRemove={() => onChange(value.filter(existing => existing !== tag))}>{tag}</ChipBlock>
        ))}
        <InputBlock
          bare
          ref={inputRef}
          id={id}
          value={draft}
          placeholder={value.length === 0 ? placeholder : ''}
          onChange={(event) => {
            const text = event.target.value
            if (text.endsWith(',')) add(text)
            else setDraft(text)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && draft.trim()) {
              event.preventDefault()
              add(draft)
            } else if (event.key === 'Backspace' && !draft && value.length > 0) {
              onChange(value.slice(0, -1))
            }
          }}
          onBlur={() => add(draft)}
          className="min-w-[80px] flex-1"
        />
      </div>
      {offered.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {offered.map(tag => (
            <ChipBlock key={tag} size="sm" onMouseDown={event => event.preventDefault()} onClick={() => add(tag)}>{tag}</ChipBlock>
          ))}
        </div>
      )}
    </FieldBlock>
  )
}

/**
 * The input for a key or token, driven by `useTabSecret`. It shows whether one
 * is saved (and its last four characters), never the value, and says so when
 * this device cannot keep secrets.
 */
export function SecretFieldBlock({
  secret,
  label,
  hint,
  placeholder = 'Paste the key',
}: {
  secret: UseTabSecretBlock
  label: string
  hint?: ReactNode
  placeholder?: string
}) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  if (!secret.available) {
    return (
      <FieldBlock label={label} hint="Keys are kept by the desktop app only. Open this tab on your Mac to add one.">
        <div className={cn(CONTROL_CLASS, 'flex h-9 items-center text-muted-foreground')}>Not available on this device</div>
      </FieldBlock>
    )
  }
  const save = async () => {
    if (!draft.trim() || busy) return
    setBusy(true)
    const saved = await secret.save(draft)
    setBusy(false)
    if (saved) setDraft('')
  }
  return (
    <FieldBlock
      label={label}
      htmlFor={id}
      hint={hint ?? (secret.saved ? `Saved ${secret.hint} · only ever sent to ${secret.host}` : 'Kept encrypted on this Mac. The page cannot read it back.')}
    >
      <div className="flex items-center gap-2">
        <PasswordInputBlock
          id={id}
          controlSize="lg"
          revealLabel="Show key"
          onPasteText={setDraft}
          className="flex-1"
          value={draft}
          placeholder={secret.saved ? 'Paste a new key to replace it' : placeholder}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void save()
            }
          }}
        />
        <Button type="button" disabled={!draft.trim() || busy} onClick={() => void save()}>Save</Button>
        {secret.saved && <Button type="button" variant="outline" onClick={() => void secret.clear()}>Clear</Button>}
      </div>
    </FieldBlock>
  )
}

/**
 * A group of fields that is saved together. Enter in a one-line field submits.
 * Put FormActionsBlock last, or, inside a SidePanelBlock, pass the panel
 * `onSubmit` and `footer` instead so the buttons stay pinned.
 */
export function FormBlock({ onSubmit, children, className }: { onSubmit: () => void; children: ReactNode; className?: string }) {
  return (
    <form
      className={cn('flex flex-col gap-4', className)}
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      {children}
    </form>
  )
}

/** Two fields on one line where there is room (first and last name, amount and date). */
export function FieldRowBlock({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
}

/** The Save and Cancel pair that ends a form. Save is a submit button. */
export function FormActionsBlock({
  submitLabel = 'Save',
  busyLabel,
  onCancel,
  busy,
  disabled,
  extra,
}: {
  submitLabel?: string
  /** What the button says while busy, where that is more than saving: "Writing…". */
  busyLabel?: string
  onCancel?: () => void
  /** While saving: the button shows it and cannot be pressed twice. */
  busy?: boolean
  disabled?: boolean
  /** On the far left, away from Save: a quiet "Remove". */
  extra?: ReactNode
}) {
  return (
    <div className="flex items-center gap-2">
      {extra}
      <div className="ml-auto flex items-center gap-2">
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" busy={busy ?? false} busyLabel={busyLabel} disabled={disabled && !busy}>{submitLabel}</Button>
      </div>
    </div>
  )
}
