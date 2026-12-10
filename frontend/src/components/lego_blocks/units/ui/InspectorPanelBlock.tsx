import type { ReactNode } from 'react'
import { X } from 'lucide-react'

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
    <aside aria-label={title} className="h-full w-[360px] max-w-[85vw] shrink-0 overflow-y-auto border-l-[0.5px] border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-950">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{meta}</p>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-0.5 text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"><X className="h-4 w-4" /></button>
      </div>
      <h2 className="mt-1 text-[16px] font-semibold leading-snug first-letter:uppercase">{title}</h2>
      {action && (
        <button type="button" onClick={action.onClick} className="mt-3 rounded-md bg-zinc-200/70 px-2.5 py-1 text-xs font-medium hover:bg-zinc-300/70 dark:bg-zinc-800 dark:hover:bg-zinc-700">{action.label}</button>
      )}
      {children}
    </aside>
  )
}

/** A labelled part of the inspector. Leave a section out when it would be empty. */
export function InspectorSectionBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.02em] text-zinc-500 dark:text-zinc-400">{label}</h3>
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
          <button type="button" onClick={link.onOpen} className="text-left text-[13px] leading-snug underline-offset-2 hover:underline">
            {link.kind && <span className="text-zinc-500 dark:text-zinc-400">{link.kind}: </span>}{link.label}
          </button>
          {link.note && <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{link.note}</p>}
        </li>
      ))}
    </ul>
  )
}
