import { useEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useOpensFromBlock } from '@/components/lego_blocks/hooks/shared/useOpensFromBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'

/**
 * A small window in the middle of the screen, for a short question or a
 * two-field form that must be answered before going on. Anything longer, or
 * anything about one item from a list, belongs in a SidePanelBlock.
 */
export function DialogBlock({
  title,
  description,
  onClose,
  children,
  footer,
  width = 420,
  busy = false,
  onSubmit,
}: {
  title: string
  description?: ReactNode
  onClose: () => void
  children?: ReactNode
  /** The buttons, right-aligned. */
  footer?: ReactNode
  width?: number
  /** While true, Esc and a click outside do nothing: work is running that
   *  must finish first (a commit, a save). Disable the footer's Cancel too. */
  busy?: boolean
  /** Makes the dialog a form: Enter in a field submits it. Give the footer's
   *  main button `type="submit"`. */
  onSubmit?: () => void
}) {
  // Opened from a place now hidden behind another: not drawn, deaf to keys (SheetFrameBlock).
  const shown = useRouteActivityBlock()
  useEffect(() => {
    if (!shown) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      if (!busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy, shown])
  const Surface = onSubmit ? 'form' : 'div'
  const surfaceRef = useRef<HTMLElement | null>(null)
  useOpensFromBlock(surfaceRef)
  return createPortal(
    // Hidden, not removed, while its place is hidden: what is typed in it stays (DURABILITY).
    <div style={shown ? SHOWN_STYLE : HIDDEN_STYLE} aria-hidden={shown ? undefined : true}>
    // Centred in what the keyboard leaves of the screen (App.tsx sets --ltm-keyboard-inset; 0 without one).
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 pb-[calc(1rem+var(--ltm-keyboard-inset,0px))] [-webkit-app-region:no-drag]" data-prevent-sheet-escape="true">
      <div className="absolute inset-0 ltm-scrim" onClick={busy ? undefined : onClose} />
      <Surface
        ref={(node: HTMLElement | null) => { surfaceRef.current = node }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ width: `min(100%, ${width}px)` }}
        className="relative z-[131] flex max-h-[calc(85vh-var(--ltm-keyboard-inset,0px))] flex-col overflow-hidden rounded-dialog border border-border/70 bg-card shadow-modal ltm-opens"
        onSubmit={onSubmit ? (event: FormEvent) => { event.preventDefault(); onSubmit() } : undefined}
      >
        <div className="px-5 pt-5">
          <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
          {description && <p className="mt-1.5 text-body leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {children && <div className="flex min-h-0 flex-col gap-4 overflow-auto px-5 pt-4">{children}</div>}
        <div className={cn('flex justify-end gap-2 px-5 pb-5', children || description ? 'pt-5' : 'pt-4')}>{footer}</div>
      </Surface>
    </div>
    </div>,
    document.body,
  )
}

/**
 * "Are you sure?" for the few things that cannot be put back. Removing an item
 * does NOT need this: the data hooks move it aside and offer Undo, which is
 * kinder than a question. Use it for clearing a whole list, or sending something.
 */
export function ConfirmDialogBlock({
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  /** The question, naming the thing: "Clear all 42 entries?" */
  title: string
  /** What will happen, and whether it can be undone. */
  description?: ReactNode
  /** The verb again: "Clear entries", never "OK" or "Yes". */
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <DialogBlock
      title={title}
      description={description}
      onClose={onCancel}
      footer={(
        <>
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>{cancelLabel}</Button>
          <Button
            type="button"
            size="sm"
            autoFocus
            onClick={onConfirm}
            className={cn(destructive && 'bg-destructive text-destructive-foreground hover:bg-destructive-vivid/90')}
          >
            {confirmLabel}
          </Button>
        </>
      )}
    />
  )
}

const SHOWN_STYLE = { display: 'contents' } as const
const HIDDEN_STYLE = { display: 'contents', visibility: 'hidden', pointerEvents: 'none' } as const
