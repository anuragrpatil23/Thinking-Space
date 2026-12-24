import type { ReactNode } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

// The inspector: a narrow column at the right of a workspace, beside the page,
// for the thing that is selected on it (a box on a canvas board, a row). The
// page stays fully usable next to it, which is the point: on a board you click
// one box after another and the inspector follows.
//
// It says what the thing is and how it connects (what it grew out of, what it
// led to), with one button to read it in full. It goes in the workspace
// frame's `inspector` slot (WorkspaceShellBlock, TabWorkspaceBlock).
//
// First built as si-research's record panel. For reading something at length,
// use RecordPanelBlock; for a form, SidePanelBlock.

export function InspectorPanelBlock({
  meta,
  title,
  action,
  onClose,
  children,
}: {
  /** One quiet line above the title: what kind of thing it is, its state, its day. */
  meta?: ReactNode
  title: string
  /** The one thing to do with it, usually opening it in full. */
  action?: { label: string; onClick: () => void }
  onClose: () => void
  /** InspectorSectionBlocks. */
  children?: ReactNode
}) {
  return (
    <aside aria-label={title} data-ltm-corner-paper="page" className="h-full w-[360px] max-w-[85vw] shrink-0 overflow-y-auto border-l-[0.5px] border-black/10 bg-sheet p-4 dark:border-white/10">
      <div className="flex items-start justify-between gap-2">
        <p className="text-label leading-4 text-muted-foreground">{meta}</p>
        <IconButtonBlock size="sm" icon={APP_ICONS.close} label="Close" className="-mr-1.5 -mt-1.5" onClick={onClose} />
      </div>
      <h2 className="mt-1 text-lead font-semibold leading-snug first-letter:uppercase">{title}</h2>
      {action && (
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={action.onClick}>{action.label}</Button>
      )}
      {children}
    </aside>
  )
}

/** A labelled part of the inspector. Leave a section out when it would be empty. */
export function InspectorSectionBlock({ label, action, children }: {
  label: string
  /** One small button at the right of the label, for all that is in it. */
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="mt-5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-body font-semibold text-foreground">{label}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

export interface InspectorLinkBlock {
  key: string
  /** A quiet word before the label saying what kind of thing it is: "idea". */
  kind?: string
  label: string
  /** A quiet line under it: a day, an outcome. */
  note?: ReactNode
  onOpen: () => void
}

/** Other things this one connects to, each a link that selects or opens it. */
export function InspectorLinksBlock({ links }: { links: InspectorLinkBlock[] }) {
  return (
    <ul className="space-y-1.5">
      {links.map(link => (
        <li key={link.key}>
          <button type="button" onClick={link.onOpen} className="text-left text-body leading-snug underline-offset-2 hover:underline">
            {link.kind && <span className="text-muted-foreground">{link.kind}: </span>}{link.label}
          </button>
          {link.note && <p className="text-caption text-muted-foreground">{link.note}</p>}
        </li>
      ))}
    </ul>
  )
}
