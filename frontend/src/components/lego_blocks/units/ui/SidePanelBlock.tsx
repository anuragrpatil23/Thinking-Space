import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ActionBarBlock, type TabActionBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { SheetCloseButtonBlock, SheetFrameBlock } from '@/components/lego_blocks/units/SheetFrameBlock'
import { cn } from '@/lib/utils'

/**
 * The panel that slides in from the right: where one thing from a list or
 * table is looked at or edited, and where a new thing is made. The page stays
 * behind it, so closing puts the person back exactly where they were.
 *
 * Esc and a click outside close it; its width can be dragged and is
 * remembered. For a form, pass `onSubmit` and put FormActionsBlock in
 * `footer`: the buttons stay pinned while the fields scroll.
 */
export function SidePanelBlock({
  title,
  eyebrow,
  onClose,
  actions = [],
  footer,
  onSubmit,
  panelKey,
  width = 460,
  children,
}: {
  title: string
  /** A small line above the title saying what kind of thing this is: "Book", "New entry". */
  eyebrow?: string
  onClose: () => void
  /** What can be done with the thing shown (Open as a note, Remove). They sit in the header. */
  actions?: TabActionBlock[]
  /** Pinned to the bottom: a form's Save and Cancel. */
  footer?: ReactNode
  /** Makes the panel a form: Enter submits, and a submit button in `footer` works. */
  onSubmit?: () => void
  /** Names where the dragged width is remembered: one per kind of panel, such as "books-detail". */
  panelKey: string
  width?: number
  children: ReactNode
}) {
  return (
    <SheetFrameBlock
      sheetKey={`personal-tab:${panelKey}`}
      defaultWidth={width}
      minWidth={340}
      onClose={onClose}
      ariaLabel={title}
      as={onSubmit ? 'form' : 'div'}
      onSubmit={onSubmit ? (event) => {
        event.preventDefault()
        onSubmit()
      } : undefined}
    >
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-5 pb-3.5 pt-4">
        <div className="min-w-0">
          {eyebrow && <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{eyebrow}</p>}
          <h2 className="mt-0.5 break-words text-[17px] font-semibold leading-snug tracking-tight text-foreground">{title}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ActionBarBlock actions={actions} maxButtons={1} />
          <SheetCloseButtonBlock onClose={onClose} />
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto px-5 py-5">{children}</div>
      {footer && <footer className="shrink-0 border-t border-border/60 px-5 py-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">{footer}</footer>}
    </SheetFrameBlock>
  )
}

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
}: {
  title: string
  description?: ReactNode
  onClose: () => void
  children?: ReactNode
  /** The buttons, right-aligned. */
  footer?: ReactNode
  width?: number
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 [-webkit-app-region:no-drag]" data-prevent-sheet-escape="true">
      <div className="absolute inset-0 bg-background/60 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ width: `min(100%, ${width}px)` }}
        className="relative z-[131] flex max-h-[85vh] flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-[0_16px_60px_rgba(20,20,24,0.22)] ltm-animate-fade-in"
      >
        <div className="px-5 pt-5">
          <h2 className="text-[16px] font-semibold tracking-tight text-foreground">{title}</h2>
          {description && <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {children && <div className="flex min-h-0 flex-col gap-4 overflow-auto px-5 pt-4">{children}</div>}
        <div className={cn('flex justify-end gap-2 px-5 pb-5', children || description ? 'pt-5' : 'pt-4')}>{footer}</div>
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
            className={cn(destructive && 'bg-red-600 text-white hover:bg-red-600/90')}
          >
            {confirmLabel}
          </Button>
        </>
      )}
    />
  )
}
