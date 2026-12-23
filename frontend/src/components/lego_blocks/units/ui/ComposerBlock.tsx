import { forwardRef, useEffect, useImperativeHandle, useRef, type CSSProperties, type ReactNode } from 'react'
import { ArrowUp, ChevronDown, type LucideIcon } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { cn } from '@/lib/utils'

// The box a person writes more than a line in, with what acts on it beside it:
// a reply, a question for the AI, a quick note, a note on a highlight. One
// object (docs/contracts/APPLE-HIG.md, "Composer"): the text and a row of
// controls inside one container, which is what lights up while you write (a
// 2px accent edge), never the text area alone. Everything in the row is 28px,
// in one corner family; on a touch screen each target is 44pt and the text 16px.
//
// It types through InlineEditorBlock, so it writes with New Note's caret and
// selection. The text grows with what is written, up to `maxHeight`, then
// scrolls. Cmd/Ctrl-Enter sends (`sendOn="enter"` for a chat: Enter sends,
// Shift-Enter is a new line); Esc is `onCancel`.

export interface ComposerBlockHandle {
  focus: () => void
}

export interface ComposerBlockProps {
  value: string
  onChange: (next: string) => void
  /** Called with the trimmed text. Leave out for a box with no send of its own. */
  onSend?: (text: string) => void
  /** Send with nothing written, for a box whose send also takes the fields beside it (a description under a title). */
  sendsEmpty?: boolean
  placeholder: string
  /** For a screen reader, when the placeholder does not say what the box is for. */
  ariaLabel?: string
  /** `mod-enter` (default): Cmd/Ctrl-Enter sends, Enter is a new line. `enter`: as in a chat. */
  sendOn?: 'mod-enter' | 'enter'
  /** Words on the send button ("Save note", "Ask") instead of the arrow. */
  sendLabel?: string
  /** While sending: the button spins and cannot be pressed again. */
  busy?: boolean
  disabled?: boolean
  autoFocus?: boolean
  /** Esc, for a box that closes. */
  onCancel?: () => void
  /** Dim markdown marks as New Note does (default); off for a chat or a plain value. */
  markdown?: boolean
  /** Lines shown before anything is written. */
  rows?: number
  /** Past this the text scrolls, in px. */
  maxHeight?: number
  /** Left of the bottom row: ComposerPillBlock pickers (a mode, a place, a +). */
  leading?: ReactNode
  /** Right of the bottom row, before the send: ComposerActionBlock icons. */
  trailing?: ReactNode
  /** A line in the bottom row when there is no `leading`: a hint, or an error in `destructive`. */
  status?: ReactNode
  /** `reading` for a box that is mostly for writing (a reply, a note); `body` (default) for a small one. */
  textSize?: 'body' | 'reading'
  /** `quiet`: no frame and no row, for text written straight onto a surface (a card on a canvas).
   *  It keeps the caret, placeholder and selection, and takes its size and colour from `style`. */
  variant?: 'boxed' | 'quiet'
  className?: string
  style?: CSSProperties
}

const TARGET = '[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11'

export const ComposerBlock = forwardRef<ComposerBlockHandle, ComposerBlockProps>(function ComposerBlock({
  value,
  onChange,
  onSend,
  placeholder,
  ariaLabel,
  sendOn = 'mod-enter',
  sendLabel,
  busy = false,
  sendsEmpty = false,
  disabled = false,
  autoFocus = false,
  rows = 2,
  maxHeight = 240,
  leading,
  trailing,
  status,
  textSize = 'body',
  onCancel,
  markdown = true,
  variant = 'boxed',
  className,
  style,
}, ref) {
  const box = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  useImperativeHandle(ref, () => ({ focus: () => box.current?.focus() }), [])
  const canSend = Boolean(onSend) && (sendsEmpty || value.trim() !== '') && !busy && !disabled

  const send = () => {
    if (canSend) onSend?.(value.trim())
  }

  const row = leading || trailing || status || onSend
  const editor = (
    <InlineEditorBlock
      ref={box}
      value={value}
      onChange={onChange}
      onCommit={onSend ? () => send() : undefined}
      onCancel={onCancel}
      multiline
      submitOn={sendOn}
      markdown={markdown}
      autoFocus={autoFocus}
      disabled={disabled}
      placeholder={placeholder}
      ariaLabel={ariaLabel ?? placeholder}
    />
  )
  if (variant === 'quiet') {
    return (
      <div
        className={cn('cursor-text overflow-y-auto [@media(pointer:coarse)]:text-base', disabled && 'cursor-not-allowed opacity-50', className)}
        style={style}
        // Below the last line still puts the caret in the text.
        onMouseDown={(event) => { if (event.target === event.currentTarget) { event.preventDefault(); box.current?.focus() } }}
      >
        {editor}
      </div>
    )
  }
  return (
    <div
      className={cn(
        'flex cursor-text flex-col rounded-panel border border-input bg-control transition-[border-color,box-shadow] duration-150 hover:border-foreground/20',
        'focus-within:border-ring focus-within:ring-1 focus-within:ring-ring focus-within:hover:border-ring',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
      style={style}
      // A click on the frame (not on a control in it) writes in the box.
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault()
          box.current?.focus()
        }
      }}
    >
      <div
        className={cn('overflow-y-auto px-3.5 pt-3 leading-relaxed [@media(pointer:coarse)]:text-base', row ? 'pb-1' : 'pb-3', textSize === 'reading' ? 'text-reading' : 'text-body')}
        style={{ minHeight: `calc(${rows} * 1.625em + ${row ? '1rem' : '1.5rem'})`, maxHeight }}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            event.preventDefault()
            box.current?.focus()
          }
        }}
      >
        {editor}
      </div>
      {row && (
        <div className="flex min-h-10 flex-wrap items-center gap-1.5 px-2 pb-2">
          {leading ? <div className="flex min-w-0 flex-wrap items-center gap-1.5">{leading}</div>
            : status ? <div className="min-w-0 truncate pl-1.5 text-label text-muted-foreground">{status}</div> : null}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {trailing}
            {trailing && onSend && <span aria-hidden className="mx-1 h-4 w-px bg-border" />}
            {onSend && (sendLabel ? (
              <button
                type="button"
                disabled={!canSend}
                onClick={send}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-control px-3 text-label font-medium transition-colors',
                  TARGET,
                  canSend ? 'bg-control-on text-white hover:bg-control-on/90 active:bg-control-on/80' : 'bg-muted text-muted-foreground',
                )}
              >
                {busy && <APP_ICONS.loading className="h-3.5 w-3.5 animate-spin" />}
                {sendLabel}
              </button>
            ) : (
              <button
                type="button"
                aria-label={busy ? 'Sending' : 'Send'}
                title={sendOn === 'enter' ? 'Send (Enter)' : 'Send (⌘↩)'}
                disabled={!canSend}
                onClick={send}
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-full transition-colors',
                  TARGET,
                  canSend ? 'bg-control-on text-white hover:bg-control-on/90 active:bg-control-on/80' : 'bg-muted text-muted-foreground',
                )}
              >
                {busy ? <APP_ICONS.loading className="h-3.5 w-3.5 animate-spin" /> : <ArrowUp className="h-4 w-4" strokeWidth={2.25} />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
})

/** A small bordered picker or toggle in a composer's row, or in a row of chips under it. */
export function ComposerPillBlock({ icon: Icon, label, onClick, menu = false, pressed, disabled, title }: {
  icon?: LucideIcon
  /** Leave out for an icon alone (a +); then `title` names it. */
  label?: string
  onClick?: () => void
  /** Shows a chevron: it opens a menu. */
  menu?: boolean
  /** For a toggle: on or off. */
  pressed?: boolean
  disabled?: boolean
  title?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label ? undefined : title}
      title={title}
      className={cn(
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-control border text-label font-medium transition-colors disabled:opacity-50',
        TARGET,
        label ? 'px-2.5' : 'w-7 justify-center',
        pressed ? 'border-transparent bg-info-vivid/15 text-info-strong' : 'border-border bg-control text-foreground hover:bg-control-over active:bg-control-press',
      )}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />}
      {label && <span className="truncate">{label}</span>}
      {menu && <ChevronDown className="-mr-0.5 h-3 w-3 shrink-0 text-muted-foreground" strokeWidth={2.25} />}
    </button>
  )
}

/** A quiet icon in a composer's row: attach, dictate, clear. `label` is what a screen reader says. */
export function ComposerActionBlock({ icon: Icon, label, onClick, disabled }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn('flex h-7 w-7 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-border/70 disabled:opacity-50', TARGET)}
    >
      <Icon className="h-4 w-4" strokeWidth={1.75} />
    </button>
  )
}

/**
 * One line of text with the action that takes it inside the same frame: "Add
 * a tag", "New section", "New folder". Enter does the action; Esc is `onCancel`.
 * The frame lights up as one, and the action sits inside at the field's height,
 * not as a second box beside it (APPLE-HIG.md, "Composer and compound fields").
 */
export function FieldActionBlock({ value, onChange, onAction, actionLabel, actionIcon: ActionIcon, placeholder, ariaLabel, disabled = false, busy = false, canAct, onCancel, controlSize = 'md', autoFocus, className }: {
  value: string
  onChange: (next: string) => void
  onAction: () => void
  /** Words on the button ("Add"); with `actionIcon` alone it is the button's name for a screen reader. */
  actionLabel: string
  /** An icon instead of the words (a +). */
  actionIcon?: LucideIcon
  placeholder: string
  ariaLabel?: string
  disabled?: boolean
  busy?: boolean
  /** Whether the action can be taken; by default, when something is written. */
  canAct?: boolean
  onCancel?: () => void
  controlSize?: 'sm' | 'md'
  autoFocus?: boolean
  className?: string
}) {
  const editor = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  const ready = (canAct ?? value.trim() !== '') && !disabled && !busy
  return (
    <div
      onMouseDown={(event) => { if (event.target === event.currentTarget) { event.preventDefault(); editor.current?.focus() } }}
      className={cn(
        'flex w-full min-w-0 cursor-text items-center gap-1 rounded-control border border-input bg-control pl-2.5 pr-1 transition-[border-color,box-shadow] duration-150 hover:border-foreground/20',
        'focus-within:border-ring/70 focus-within:ring-[3px] focus-within:ring-ring/20 focus-within:hover:border-ring/70 [@media(pointer:coarse)]:text-base',
        controlSize === 'sm' ? 'h-7 text-label' : 'h-8 text-body',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <InlineEditorBlock
        ref={editor}
        className="min-w-0 flex-1 overflow-hidden"
        value={value}
        onChange={onChange}
        onCommit={() => { if (ready) onAction() }}
        onCancel={onCancel}
        markdown={false}
        autoFocus={autoFocus}
        disabled={disabled || busy}
        placeholder={placeholder}
        ariaLabel={ariaLabel ?? placeholder}
      />
      <button
        type="button"
        disabled={!ready}
        onMouseDown={event => event.preventDefault()}
        onClick={onAction}
        aria-label={ActionIcon ? actionLabel : undefined}
        title={ActionIcon ? actionLabel : undefined}
        className={cn(
          'inline-flex shrink-0 items-center justify-center gap-1 rounded-[7px] font-medium transition-colors disabled:text-muted-foreground/60',
          controlSize === 'sm' ? 'h-5' : 'h-6',
          ActionIcon ? (controlSize === 'sm' ? 'w-5' : 'w-6') : 'px-2 text-label',
          ready ? 'text-info-strong hover:bg-info-vivid/15 active:bg-info-vivid/25' : '',
          TARGET,
        )}
      >
        {busy ? <APP_ICONS.loading className="h-3.5 w-3.5 animate-spin" /> : ActionIcon ? <ActionIcon className="h-3.5 w-3.5" strokeWidth={2} /> : actionLabel}
      </button>
    </div>
  )
}
