import { useLatestNotesBlock } from '@/components/lego_blocks/hooks/shared/useLatestNotesBlock'
import type { WidgetPropsBlock } from '@/components/lego_blocks/units/widgetsBlock'
import { timeAgoBlock } from '@/services/lego_blocks/units/timeAgoBlock'

const MOST = 12
const ROW = 'w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'

/* On the iPhone it stands among Home's tiles: their padding and caption, words of a list's size, rows for a finger. */
const PHONE_BOX = '[html[data-ltm-ios-phone=true]_&]:px-5 [html[data-ltm-ios-phone=true]_&]:pb-2 [html[data-ltm-ios-phone=true]_&]:pt-[18px]'
const PHONE_CAPTION = '[html[data-ltm-ios-phone=true]_&]:pb-1.5 [html[data-ltm-ios-phone=true]_&]:text-caption [html[data-ltm-ios-phone=true]_&]:font-medium [html[data-ltm-ios-phone=true]_&]:text-muted-foreground'
const PHONE_NAME = '[html[data-ltm-ios-phone=true]_&]:text-lead'
/** One note alone is shown with its first lines there, also on a tall card. */
const PHONE_ALONE = { note: '[html[data-ltm-ios-phone=true]_&]:!flex', list: '[html[data-ltm-ios-phone=true]_&]:!hidden', caption: '[html[data-ltm-ios-phone=true]_&]:!inline', captionOfList: '[html[data-ltm-ios-phone=true]_&]:!hidden' }
const NOT_ALONE = { note: '', list: '', caption: '', captionOfList: '' }

/** Latest notes. The card's size says how much: the last note with its first lines, then names, then names with a line or two. */
export default function LatestNotesWidgetBlock({ open, withoutToday }: WidgetPropsBlock) {
  const notes = useLatestNotesBlock(MOST, false, withoutToday)
  if (!notes) return null
  const last = notes[0]
  const alone = notes.length === 1 ? PHONE_ALONE : NOT_ALONE
  const openNote = (path: string) => open(`/thinking-space?file=${encodeURIComponent(path)}`)
  // A press on a note opens it; the canvas would first take it for picking the card up.
  const keep = (event: { stopPropagation: () => void }) => event.stopPropagation()
  return (
    <section aria-label="Latest notes" className="h-full [container-type:size]">
      <div className={`flex h-full flex-col px-4 py-3.5 ${PHONE_BOX}`}>
        <h2 className={`shrink-0 pb-2 text-label font-semibold ${PHONE_CAPTION}`}>
          <span className={`[@container(min-height:200px)]:hidden ${alone.caption}`}>Last note</span>
          <span className={`hidden [@container(min-height:200px)]:inline ${alone.captionOfList}`}>Latest notes</span>
        </h2>
        {!last && <p className="text-label text-muted-foreground">What you write shows here.</p>}
        {last && (
          <button type="button" onMouseDown={keep} onClick={() => openNote(last.path)} className={`${ROW} flex min-h-0 flex-1 flex-col [@container(min-height:200px)]:hidden ${alone.note}`}>
            <span className="w-full truncate text-lead font-semibold leading-6">{last.title}</span>
            <span className="line-clamp-2 text-label text-muted-foreground">{last.excerpt}</span>
            <span className="mt-auto pt-1 text-label text-muted-foreground">{timeAgoBlock(last.changedAt)}</span>
          </button>
        )}
        {/* Whole rows only: one that does not fit goes into a second column, out of sight. */}
        <ul className={`hidden min-h-0 flex-1 flex-col flex-wrap overflow-hidden [@container(min-height:200px)]:flex ${alone.list}`}>
          {notes.map(note => (
            <li key={note.path} className="w-full border-t border-border/70">
              <button type="button" onMouseDown={keep} onClick={() => openNote(note.path)} className={`${ROW} flex flex-col justify-center py-2 [@media(pointer:coarse)]:min-h-11`}>
                <span className="flex w-full items-baseline justify-between gap-3">
                  <span data-one-line className={`min-w-0 truncate text-reading font-medium leading-5 ${PHONE_NAME}`}>{note.title}</span>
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
