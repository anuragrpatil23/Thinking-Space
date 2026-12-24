import type { ReactNode } from 'react'

/**
 * The inside of a small widget on Home: what it is about, one figure, and a line or a few names under it. A press
 * anywhere opens the tab. For a widget that says one thing; one that lists things draws its own rows.
 */
export function WidgetGlanceBlock({ title, figure, says, lines = [], onOpen }: {
  title: string
  /** Usually a count. Null while it is not known. */
  figure: ReactNode
  /** What the figure counts, or what is true when there is nothing: "plants need water". */
  says: string
  /** Names under it; those the card has no room for are left out. */
  lines?: readonly string[]
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      // The canvas would take the press for picking the card up.
      onMouseDown={event => event.stopPropagation()}
      onClick={onOpen}
      className="flex h-full w-full flex-col px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <span className="w-full shrink-0 truncate text-label font-semibold">{title}</span>
      {figure !== null && (
        <>
          <span className="mt-1.5 shrink-0 text-display font-semibold leading-none tabular-nums">{figure}</span>
          <span className="mt-1 w-full shrink-0 truncate text-label text-muted-foreground">{says}</span>
          {/* Whole lines only: one that does not fit goes into a second column, out of sight. */}
          <span className="mt-2 flex min-h-0 w-full flex-1 flex-col flex-wrap overflow-hidden">
            {lines.map((line, index) => <span key={index} className="w-full truncate text-body leading-5">{line}</span>)}
          </span>
        </>
      )}
    </button>
  )
}
