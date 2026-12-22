import { useRef, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { overlayWrapperBlock, useOverlayBlock } from '@/components/lego_blocks/hooks/shared/useOverlayBlock'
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
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const overlay = useOverlayBlock(wrapperRef, { layer: 130, modal: true, focusIn: 'always', onClose: () => { if (!busy) onClose() } })
  const Surface = onSubmit ? 'form' : 'div'
  const surfaceRef = useRef<HTMLElement | null>(null)
  useOpensFromBlock(surfaceRef)
  return createPortal(
    // Centred in what the keyboard and the status bar leave of the screen (App.tsx sets both; 0 without them).
    <div ref={wrapperRef} {...overlayWrapperBlock(overlay)} data-prevent-sheet-escape="true">
    <div className="fixed inset-0 flex items-center justify-center p-4 pb-[calc(1rem+var(--ltm-keyboard-inset,0px))] pt-[max(1rem,var(--ltm-safe-top,0px))] [-webkit-app-region:no-drag]">
      <div className="absolute inset-0 ltm-scrim" onClick={busy ? undefined : onClose} />
      <Surface
        ref={(node: HTMLElement | null) => { surfaceRef.current = node }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={{ width: `min(100%, ${width}px)` }}
        className="relative flex max-h-[min(100%,calc(85vh-var(--ltm-keyboard-inset,0px)))] flex-col overflow-hidden rounded-dialog border border-border/70 bg-card shadow-modal outline-none ltm-opens"
        onSubmit={onSubmit ? (event: FormEvent) => { event.preventDefault(); onSubmit() } : undefined}
      >
        <div className="max-h-[40vh] shrink-0 overflow-y-auto overscroll-contain break-words px-5 pt-5">
          <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
          {description && <p className="mt-1.5 text-body leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {children && <div className="flex min-h-0 flex-col gap-4 overflow-auto overscroll-contain px-5 pt-4">{children}</div>}
        <div className={cn('flex shrink-0 flex-wrap justify-end gap-2 px-5 pb-5', children || description ? 'pt-5' : 'pt-4')}>{footer}</div>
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

