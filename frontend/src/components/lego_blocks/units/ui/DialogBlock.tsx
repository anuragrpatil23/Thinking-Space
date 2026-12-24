import { useLayoutEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'
import { useNativeChromeImmersionBlock } from '@/components/lego_blocks/hooks/shared/useNativeChromeImmersionBlock'
import { useOpensFromBlock } from '@/components/lego_blocks/hooks/shared/useOpensFromBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'
import { hapticBlock } from '@/services/lego_blocks/units/hapticBlock'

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
  /** Makes the dialog a form: it starts in its first field, and Enter in a field submits it. Give the footer's
   *  main button `type="submit"`. */
  onSubmit?: () => void
}) {
  const Surface = onSubmit ? 'form' : 'div'
  const surfaceRef = useRef<HTMLElement | null>(null)
  useOpensFromBlock(surfaceRef)
  // The iPhone's and iPad's bars lie over the page and would not dim with it.
  useNativeChromeImmersionBlock(true)
  // A form starts in its first field, so that typing goes on without a click. After the overlay's own
  // effect, which gave the surface the focus if it may have it; a field with `autoFocus` keeps its own.
  // Not under a finger: the keyboard would come up over what the dialog says.
  const isForm = Boolean(onSubmit)
  useLayoutEffect(() => {
    const surface = surfaceRef.current
    if (!isForm || !surface || document.activeElement !== surface || window.matchMedia?.('(pointer: coarse)').matches) return
    surface.querySelector<HTMLElement>('input:not([type="hidden"], [type="file"], :disabled), textarea:not(:disabled), [contenteditable="true"]')?.focus({ preventScroll: true })
  }, [isForm])
  return (
    // Centred in what the keyboard and the status bar leave of the screen (App.tsx sets both; 0 without them).
    // With a keyboard, 3rem more: its round ✓ stands above it at the right, where the main button is.
    <OverlaySurfaceBlock layer={130} onClose={() => { if (!busy) onClose() }} focusIn="always" data-prevent-sheet-escape="true">
    <div className="fixed inset-0 flex items-center justify-center p-4 pb-[calc(1rem+var(--ltm-keyboard-inset,0px)+min(var(--ltm-keyboard-inset,0px),3rem))] pt-[max(1rem,var(--ltm-safe-top,0px))] [-webkit-app-region:no-drag]">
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
          <h2 className="text-lead leading-6 font-semibold tracking-tight text-foreground">{title}</h2>
          {description && <p className="mt-1.5 text-body leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {children && <div className="flex min-h-0 flex-col gap-4 overflow-auto overscroll-contain px-5 pt-4">{children}</div>}
        <div className={cn('flex shrink-0 flex-wrap justify-end gap-2 px-5 pb-5', children || description ? 'pt-5' : 'pt-4')}>{footer}</div>
      </Surface>
    </div>
    </OverlaySurfaceBlock>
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
          <Button type="button" variant="outline" onClick={onCancel}>{cancelLabel}</Button>
          <Button
            type="button"
            autoFocus
            onClick={() => { if (destructive) hapticBlock('delete'); onConfirm() }}
            destructive={destructive}
          >
            {confirmLabel}
          </Button>
        </>
      )}
    />
  )
}

