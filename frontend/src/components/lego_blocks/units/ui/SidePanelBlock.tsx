import type { ReactNode } from 'react'
import { ActionBarBlock, type TabActionBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { SheetCloseButtonBlock, SheetFrameBlock } from '@/components/lego_blocks/units/SheetFrameBlock'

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
  description,
  headerAccessory,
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
          {eyebrow && <p className="text-caption font-semibold uppercase tracking-[0.14em] text-muted-foreground">{eyebrow}</p>}
          <h2 className="mt-0.5 break-words text-section font-semibold leading-snug tracking-tight text-foreground">{title}</h2>
          {description && <div className="mt-0.5 text-body text-muted-foreground">{description}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {headerAccessory}
          <ActionBarBlock actions={actions} maxButtons={1} />
          <SheetCloseButtonBlock onClose={onClose} />
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto px-5 py-5">{children}</div>
      {footer && <footer className="shrink-0 border-t border-border/60 px-5 py-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">{footer}</footer>}
    </SheetFrameBlock>
  )
}
