import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { Check } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/lego_blocks/units/ui/select'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import type { UseTabSecretBlock } from '@/components/lego_blocks/hooks/useTabSecretBlock'
import { cn } from '@/lib/utils'

// Everything a person types or picks. Each field is a label, the control, and
// one line under it (a hint, or the error in its place). `onChange` always
// hands back the value itself, never a browser event.
//
// Text is 16px on a phone: below that iOS zooms the page on focus.
//
// The two text fields type through `InlineEditorBlock`, so a form in any tab
// writes with the New Note caret and selection; the other controls stay native.

const CONTROL_CLASS =
  'w-full rounded-control border border-input bg-background px-3 text-body text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus:border-ring focus:ring-2 focus:ring-ring/20 disabled:opacity-50 max-sm:text-base'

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
const TEXT_CONTROL_CLASS =
  'w-full cursor-text rounded-control border border-input bg-background px-3 text-body text-foreground transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20 max-sm:text-base'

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
        className={cn(TEXT_CONTROL_CLASS, 'flex h-9 items-center', disabled && 'opacity-50', chrome.error && 'border-destructive-vivid/60')}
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
  return (
    <FieldBlock {...chrome} htmlFor={id}>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={shown}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={Boolean(chrome.error)}
          onChange={(event) => {
            const text = event.target.value.replace(',', '.')
            if (!/^-?\d*\.?\d*$/.test(text)) return
            setDraft(text)
            if (text === '' || text === '-' || text === '.') {
              onChange(null)
              return
            }
            const parsed = Number(text)
            if (Number.isFinite(parsed)) onChange(parsed)
          }}
          onBlur={() => {
            setDraft(null)
            if (value === null) return
            const stepped = step ? Math.round(value / step) * step : value
            const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, stepped))
            if (clamped !== value) onChange(clamped)
          }}
          className={cn(CONTROL_CLASS, 'h-9 tabular-nums', unit && 'pr-12', chrome.error && 'border-destructive-vivid/60')}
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
  ...chrome
}: FieldChromeProps & {
  value: string | null
  onChange: (next: string | null) => void
  min?: string
  max?: string
  disabled?: boolean
}) {
  const id = useId()
  return (
    <FieldBlock {...chrome} htmlFor={id}>
      <input
        id={id}
        type="date"
        value={value ?? ''}
        min={min}
        max={max}
        disabled={disabled}
        aria-invalid={Boolean(chrome.error)}
        onChange={event => onChange(event.target.value || null)}
        className={cn(CONTROL_CLASS, 'h-9', !value && 'text-muted-foreground', chrome.error && 'border-destructive-vivid/60')}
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
  return (
    <FieldBlock {...chrome} htmlFor={id}>
      {/* '' is "nothing chosen yet"; undefined would hand the field its own memory, and it warns when a choice comes. */}
      <Select value={value ?? ''} onValueChange={next => onChange(next as V)} disabled={disabled}>
        <SelectTrigger id={id} className={cn('h-9 text-body max-sm:text-base', chrome.error && 'border-destructive-vivid/60')}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        {/* Above a side panel (z-121) and a dialog (z-131), where a field usually lives. */}
        <SelectContent className="z-[150]">
          {normalized.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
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
    <label htmlFor={id} className={cn('flex cursor-pointer items-center justify-between gap-4', disabled && 'cursor-default opacity-60', className)}>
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
  const box = (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label ? undefined : ariaLabel}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation()
        onChange(!checked)
      }}
      className={cn(
        'relative flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors before:absolute before:-inset-2.5 before:content-[\'\'] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50',
        checked ? 'border-foreground bg-foreground text-background' : 'border-foreground/30 bg-background hover:border-foreground/60',
      )}
    >
      {checked && <Check className="h-3 w-3" strokeWidth={3} />}
    </button>
  )
  if (!label) return <span className={className}>{box}</span>
  return (
    <span className={cn('inline-flex items-center gap-2.5 text-body text-foreground', className)}>
      {box}
      <span className="cursor-pointer" onClick={() => !disabled && onChange(!checked)}>{label}</span>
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
}: {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  className?: string
  autoFocus?: boolean
}) {
  return (
    <div className={cn('relative w-full max-w-[280px]', className)}>
      <APP_ICONS.search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={event => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) {
            event.stopPropagation()
            onChange('')
          }
        }}
        className={cn(CONTROL_CLASS, 'h-8 pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden')}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <APP_ICONS.close className="h-3.5 w-3.5" />
        </button>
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
    const tag = raw.trim().replace(/,+$/, '').trim()
    setDraft('')
    if (tag && !value.some(existing => existing.toLowerCase() === tag.toLowerCase())) onChange([...value, tag])
  }
  const offered = draft.trim()
    ? suggestions.filter(tag => tag.toLowerCase().startsWith(draft.trim().toLowerCase()) && !value.includes(tag)).slice(0, 5)
    : []
  return (
    <FieldBlock {...chrome} htmlFor={id}>
      <div
        className={cn(CONTROL_CLASS, 'flex min-h-9 flex-wrap items-center gap-1.5 px-2 py-1.5 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20')}
        onClick={() => inputRef.current?.focus()}
      >
        {value.map(tag => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-label text-foreground">
            {tag}
            <button type="button" aria-label={`Remove ${tag}`} onClick={() => onChange(value.filter(existing => existing !== tag))} className="rounded-full text-muted-foreground hover:text-foreground">
              <APP_ICONS.close className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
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
          className="min-w-[80px] flex-1 bg-transparent text-body outline-none placeholder:text-muted-foreground/70 max-sm:text-base"
        />
      </div>
      {offered.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {offered.map(tag => (
            <button key={tag} type="button" onMouseDown={event => event.preventDefault()} onClick={() => add(tag)} className="rounded-full border border-border/70 px-2 py-0.5 text-label text-muted-foreground hover:bg-muted hover:text-foreground">
              {tag}
            </button>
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
        <input
          id={id}
          type="password"
          autoComplete="off"
          value={draft}
          placeholder={secret.saved ? 'Paste a new key to replace it' : placeholder}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void save()
            }
          }}
          className={cn(CONTROL_CLASS, 'h-9')}
        />
        <Button type="button" size="sm" disabled={!draft.trim() || busy} onClick={() => void save()}>Save</Button>
        {secret.saved && <Button type="button" size="sm" variant="outline" onClick={() => void secret.clear()}>Clear</Button>}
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
  busyLabel = 'Saving…',
  onCancel,
  busy,
  disabled,
  extra,
}: {
  submitLabel?: string
  /** What the button says while busy: "Writing…". */
  busyLabel?: string
  onCancel?: () => void
  /** While saving: the button says so and cannot be pressed twice. */
  busy?: boolean
  disabled?: boolean
  /** On the far left, away from Save: a quiet "Remove". */
  extra?: ReactNode
}) {
  return (
    <div className="flex items-center gap-2">
      {extra}
      <div className="ml-auto flex items-center gap-2">
        {onCancel && <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" size="sm" disabled={busy || disabled}>{busy ? busyLabel : submitLabel}</Button>
      </div>
    </div>
  )
}
