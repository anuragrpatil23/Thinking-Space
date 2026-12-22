// The card shown while resting on a link to a note: its title, its summary if it
// has one, and its first lines. Fixed to the viewport just under the link (above
// it when there is no room below), and never takes the pointer: it is a glance,
// the link is still what you click.

import { HoverCardBlock } from '@/components/lego_blocks/units/ui/HoverCardBlock'

export interface LinkPreviewCardBlockProps {
  anchorRect: { left: number; top: number; bottom: number }
  title: string
  summary?: string
  excerpt: string
  path: string
  /** Shown instead of the excerpt while the note is being read. */
  loading?: boolean
}


export default function LinkPreviewCardBlock({ anchorRect, title, summary, excerpt, path, loading }: LinkPreviewCardBlockProps) {
  const folder = path.split('/').slice(0, -1).join('/')

  const { left, top, bottom } = anchorRect
  return (
    <HoverCardBlock anchor={{ left, top, bottom, right: left }} width={340} className="rounded-panel px-3.5 py-3 text-foreground ltm-motion-fast animate-in fade-in-0">
      <div className="truncate text-body font-semibold leading-snug">{title}</div>
      {folder && <div className="mt-0.5 truncate text-caption text-muted-foreground">{folder}</div>}
      {summary && <div className="mt-2 text-label italic leading-relaxed text-muted-foreground line-clamp-2">{summary}</div>}
      {loading
        ? <div className="mt-2 h-10 animate-pulse rounded bg-muted/60" />
        : excerpt && <div className="mt-2 text-body leading-relaxed line-clamp-6">{excerpt}</div>}
    </HoverCardBlock>
  )
}
