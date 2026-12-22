import { useMemo } from 'react'
import type { RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { groupFeedNotesByDayBlock } from '@/services/lego_blocks/units/feedNoteBlock'
import { useFeedNotesBlock } from '@/components/lego_blocks/hooks/shared/useFeedNotesBlock'
import { WorkspacePanelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { FeedNotesByDayBlock } from '@/components/lego_blocks/integrations/FeedNotesByDayBlock'

/** Days shown on the Overview; everything stays in Noticed and the notes file. */
const OVERVIEW_DAYS_BLOCK = 5

/** The Overview's "From your reading": questions, comments and tagged articles, by day. */
export function FeedReadingNotesPanelBlock({ feeds, onOpenItem }: { feeds: RssFeedResultBlock[]; onOpenItem: (item: RssFeedItemBlock) => void }) {
  const notes = useFeedNotesBlock()
  const days = useMemo(() => groupFeedNotesByDayBlock(notes).slice(0, OVERVIEW_DAYS_BLOCK), [notes])
  const itemsById = useMemo(() => {
    const ids = new Set(days.flatMap(d => d.articles.map(a => a.itemId)))
    return new Map(feeds.flatMap(f => f.items).filter(i => ids.has(i.id)).map(i => [i.id, i]))
  }, [feeds, days])
  if (days.length === 0) return null

  return (
    <WorkspacePanelBlock className="px-5 pb-2 pt-[18px] text-body">
      <p className="font-semibold">From your reading</p>
      <p className="mb-1 text-caption text-muted-foreground">Press Q or C while reading to add one</p>
      <FeedNotesByDayBlock
        dense
        days={days}
        openDays={1}
        onOpenArticle={(article) => {
          const item = itemsById.get(article.itemId)
          return item ? () => onOpenItem(item) : null
        }}
      />
    </WorkspacePanelBlock>
  )
}
