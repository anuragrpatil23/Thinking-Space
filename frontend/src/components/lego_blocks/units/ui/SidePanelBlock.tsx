import { useRef, useState, type ReactNode } from 'react'
import { ConfirmDialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { ActionBarBlock, type TabActionBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { SheetCloseButtonBlock, SheetFrameBlock } from '@/components/lego_blocks/units/SheetFrameBlock'

/**
 * The panel that slides in from the right: where one thing from a list or
 * table is looked at or edited, and where a new thing is made. The page stays
 * behind it, so closing puts the person back exactly where they were.
 *
 * Esc and a click outside close it. A form that was typed in asks first, for a click beside it is easily
 * made and the words would be gone; its Cancel does not ask. Its width can be dragged and is
 * remembered. For a form, pass `onSubmit` and put FormActionsBlock in
 * `footer`: the buttons stay pinned while the fields scroll.
 *
 * `wide` is for something to look at beside where you are, a table or a whole
 * brief: nearly the window's width, on the page's ground so that cards show.
 */
export function SidePanelBlock({
  title,
  eyebrow,
  description,
  headerAccessory,
  onClose,
  actions = [],
  footer,
  onSubmit,
  panelKey,
  wide = false,
  width,
  children,
}: {
  title: string
  /** A small line above the title saying what kind of thing this is: "Book", "New entry". */
  eyebrow?: string
  /** A line under the title: what to do here, or what this is. */
  description?: ReactNode
  /** A control that belongs to the whole panel, beside the close button (a Live / Sim switch). */
  headerAccessory?: ReactNode
  onClose: () => void
  /** What can be done with the thing shown (Open as a note, Remove). They sit in the header. */
  actions?: TabActionBlock[]
  /** Pinned to the bottom: a form's Save and Cancel. */
  footer?: ReactNode
  /** Makes the panel a form: Enter submits, and a submit button in `footer` works. */
  onSubmit?: () => void
  /** Names where the dragged width is remembered: one per kind of panel, such as "books-detail". */
  panelKey: string
  /** For one row's full detail or a table, not a form. It remembers a width of its own. */
  wide?: boolean
  /** How wide it opens the first time; 460, and 1180 when it is `wide`. */
  width?: number
  children: ReactNode
}) {
  const isTyped = useRef(false)
  const [asks, setAsks] = useState(false)
  const close = () => { if (onSubmit && isTyped.current) setAsks(true); else onClose() }
  return (
    <>
    <SheetFrameBlock
      sheetKey={`personal-tab:${panelKey}${wide ? ':wide' : ''}`}
      defaultWidth={width ?? (wide ? Math.min(1180, Math.round(window.innerWidth * 0.94)) : 460)}
      minWidth={wide ? 520 : 340}
      onClose={close}
      ariaLabel={title}
      as={onSubmit ? 'form' : 'div'}
      onSubmit={onSubmit ? (event) => {
        event.preventDefault()
        onSubmit()
      } : undefined}
    >
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-5 pb-3.5 pt-4">
        <div className="min-w-0">
          {eyebrow && <p className="text-label font-medium text-muted-foreground">{eyebrow}</p>}
          <h2 className="mt-0.5 break-words text-section font-semibold leading-snug tracking-tight text-foreground">{title}</h2>
          {description && <div className="mt-0.5 text-body text-muted-foreground">{description}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {headerAccessory}
          <ActionBarBlock actions={actions} maxButtons={1} />
          <SheetCloseButtonBlock onClose={close} />
        </div>
      </header>
      <div onInput={() => { isTyped.current = true }} className={wide ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain bg-ground p-4' : 'flex min-h-0 flex-1 flex-col gap-5 overflow-auto px-5 py-5'}>{children}</div>
      {footer && <footer className="shrink-0 border-t border-border/60 px-5 py-3 pb-[max(var(--ltm-safe-bottom,0px),0.75rem)]">{footer}</footer>}
    </SheetFrameBlock>
    {asks && <ConfirmDialogBlock title="Discard what you typed?" description="It is not saved yet." confirmLabel="Discard" cancelLabel="Keep writing" destructive onCancel={() => setAsks(false)} onConfirm={onClose} />}
    </>
  )
}
