import { useLatestNotesBlock } from '@/components/lego_blocks/hooks/shared/useLatestNotesBlock'
import type { WidgetPropsBlock } from '@/components/lego_blocks/units/widgetsBlock'
import { timeAgoBlock } from '@/services/lego_blocks/units/timeAgoBlock'

const MOST = 12
const ROW = 'w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'

/** Latest notes. The card's size says how much: the last note with its first lines, then names, then names with a line or two. */
export default function LatestNotesWidgetBlock({ open }: WidgetPropsBlock) {
  const notes = useLatestNotesBlock(MOST)
  if (!notes) return null
  const last = notes[0]
  const openNote = (path: string) => open(`/thinking-space?file=${encodeURIComponent(path)}`)
  // A press on a note opens it; the canvas would first take it for picking the card up.
  const keep = (event: { stopPropagation: () => void }) => event.stopPropagation()
  return (
    <section aria-label="Latest notes" className="h-full [container-type:size]">
      <div className="flex h-full flex-col px-4 py-3.5">
        <h2 className="shrink-0 pb-2 text-label font-semibold">
          <span className="[@container(min-height:200px)]:hidden">Last note</span>
          <span className="hidden [@container(min-height:200px)]:inline">Latest notes</span>
        </h2>
        {!last && <p className="text-label text-muted-foreground">What you write shows here.</p>}
        {last && (
          <button type="button" onMouseDown={keep} onClick={() => openNote(last.path)} className={`${ROW} flex min-h-0 flex-1 flex-col [@container(min-height:200px)]:hidden`}>
            <span className="w-full truncate text-lead font-semibold leading-6">{last.title}</span>
            <span className="line-clamp-2 text-label text-muted-foreground">{last.excerpt}</span>
            <span className="mt-auto pt-1 text-label text-muted-foreground">{timeAgoBlock(last.changedAt)}</span>
          </button>
        )}
        {/* Whole rows only: one that does not fit goes into a second column, out of sight. */}
        <ul className="hidden min-h-0 flex-1 flex-col flex-wrap overflow-hidden [@container(min-height:200px)]:flex">
          {notes.map(note => (
            <li key={note.path} className="w-full border-t border-border/70">
              <button type="button" onMouseDown={keep} onClick={() => openNote(note.path)} className={`${ROW} flex flex-col py-2`}>
                <span className="flex w-full items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-reading font-medium leading-5">{note.title}</span>
                  <span className="shrink-0 text-label text-muted-foreground">{timeAgoBlock(note.changedAt)}</span>
                </span>
                {note.excerpt && <span className="hidden w-full text-label text-muted-foreground [@container(min-height:320px)_and_(min-width:340px)]:line-clamp-2">{note.excerpt}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
