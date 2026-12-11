// The card shown while resting on a link to a note: its title, its summary if it
// has one, and its first lines. Fixed to the viewport just under the link (above
// it when there is no room below), and never takes the pointer: it is a glance,
// the link is still what you click.

import { createPortal } from 'react-dom'

export interface LinkPreviewCardBlockProps {
  anchorRect: { left: number; top: number; bottom: number }
  title: string
  summary?: string
  excerpt: string
  path: string
  /** Shown instead of the excerpt while the note is being read. */
  loading?: boolean
}

const CARD_WIDTH = 340
const CARD_GAP = 8
const ESTIMATED_HEIGHT = 180

export default function LinkPreviewCardBlock({ anchorRect, title, summary, excerpt, path, loading }: LinkPreviewCardBlockProps) {
  if (typeof document === 'undefined') return null
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  const left = Math.max(8, Math.min(anchorRect.left, viewportWidth - CARD_WIDTH - 8))
  const below = anchorRect.bottom + CARD_GAP
  const placeAbove = below + ESTIMATED_HEIGHT > viewportHeight && anchorRect.top > ESTIMATED_HEIGHT + CARD_GAP
  const style: React.CSSProperties = placeAbove
    ? { left, bottom: viewportHeight - anchorRect.top + CARD_GAP, width: CARD_WIDTH }
    : { left, top: below, width: CARD_WIDTH }
  const folder = path.split('/').slice(0, -1).join('/')

  return createPortal(
    <div
      role="tooltip"
      className="pointer-events-none fixed z-[130] rounded-xl border border-border/70 bg-popover px-3.5 py-3 text-popover-foreground shadow-lg ltm-motion-fast animate-in fade-in-0"
      style={style}
    >
      <div className="truncate text-[13px] font-semibold leading-snug">{title}</div>
      {folder && <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{folder}</div>}
      {summary && <div className="mt-2 text-[12px] italic leading-relaxed text-muted-foreground line-clamp-2">{summary}</div>}
      {loading
        ? <div className="mt-2 h-10 animate-pulse rounded bg-muted/60" />
        : excerpt && <div className="mt-2 text-[12.5px] leading-relaxed line-clamp-6">{excerpt}</div>}
    </div>,
    document.body,
  )
}
