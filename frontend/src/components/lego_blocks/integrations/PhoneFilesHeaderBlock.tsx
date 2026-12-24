import { ChevronLeft, SquarePen } from 'lucide-react'
import { PhoneLargeTitleBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { SearchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'

/** The folder's name, the way back, a new note in it, and the rest behind the three dots. */
export default function PhoneFilesHeaderBlock({ title, cameFrom, onBack, onNewNote, entries, search }: {
  title: string
  /** The page one came from, or null at the top. */
  cameFrom: string | null
  onBack: () => void
  onNewNote?: () => void
  entries: ContextMenuEntryBlock[]
  /** Only in a folder: the dock's own search looks through everything. */
  search: { query: string; onChange: (query: string) => void } | null
}) {
  return (
    <>
      <PhoneLargeTitleBlock
        title={title}
        leading={cameFrom !== null && (
          <button type="button" aria-label={`Back to ${cameFrom}`} onClick={onBack} className="ltm-touch-target flex min-w-0 items-center rounded-control pl-1 pr-2 text-section text-control-on active:opacity-60">
            <ChevronLeft aria-hidden="true" className="h-6 w-6 shrink-0" />
            <span className="truncate">{cameFrom}</span>
          </button>
        )}
        trailing={(
          <>
            {onNewNote && (
              <Button type="button" square title={cameFrom === null ? 'New note' : `New note in ${title}`} aria-label={cameFrom === null ? 'New note' : `New note in ${title}`} className="ltm-touch-target" onClick={onNewNote}>
                <SquarePen strokeWidth={1.75} />
              </Button>
            )}
            <OverflowMenuButtonBlock title="More for this folder" className="ltm-touch-target" entries={entries} />
          </>
        )}
      />
      {search && (
        <div className="px-4 pb-3 pt-1" data-ltm-page-search>
          <SearchFieldBlock value={search.query} onChange={search.onChange} placeholder={`Search in ${title}`} className="max-w-none" />
        </div>
      )}
    </>
  )
}
