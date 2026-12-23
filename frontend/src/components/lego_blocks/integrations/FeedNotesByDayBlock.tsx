import { useState, type ReactNode } from 'react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { rssDayLabelBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { removeFeedNotesOrch } from '@/services/orchestrators/feedNotesOrch'
import { FeedNoteKindBadgeBlock, FeedNoteLineBlock } from '@/components/lego_blocks/units/FeedNoteLineBlock'
import type { FeedNoteArticleBlock } from '@/services/lego_blocks/units/feedNoteBlock'
import TagLabelBlock from '@/components/lego_blocks/units/TagLabelBlock'

/**
 * What reading left behind, by day: one row per article with its tags, and
 * its questions and comments under it. The newest `openDays` days are open;
 * older ones fold to a line. × on a question or comment takes just that one;
 * × on the article takes its tags away (the questions stay).
 */
export function FeedNotesByDayBlock({ days, openDays = 2, onOpenArticle, articleActions, dense = false }: {
  days: Array<{ day: string; articles: FeedNoteArticleBlock[] }>
  openDays?: number
  /** Opens the article when it is still in the feed; null when it is not */
  onOpenArticle?: (article: FeedNoteArticleBlock) => (() => void) | null
  /** Extra actions on an article row (Noticed: Write it down) */
  articleActions?: (article: FeedNoteArticleBlock) => ReactNode
  /** The Overview's side column */
  dense?: boolean
}) {
  const [toggled, setToggled] = useState<Set<string>>(new Set())
  const toggle = (day: string) => setToggled(prev => {
    const next = new Set(prev)
    if (next.has(day)) next.delete(day)
    else next.add(day)
    return next
  })

  return (
    <div>
      {days.map(({ day, articles }, index) => {
        const open = (index < openDays) !== toggled.has(day)
        return (
          <div key={day}>
            <button
              type="button"
              onClick={() => toggle(day)}
              className={cn('flex w-full items-center gap-1.5 py-2 text-left text-label font-medium text-muted-foreground hover:text-foreground/90', index > 0 && 'border-t border-border/80', dense ? '' : 'px-5')}
            >
              <ChevronRight className={cn('h-3 w-3 transition-transform', open && 'rotate-90')} />
              {rssDayLabelBlock(day)}
              <span className="font-normal tabular-nums text-muted-foreground/70">{articles.length}</span>
            </button>
            {open && articles.map(article => {
              const openArticle = onOpenArticle?.(article) ?? null
              return (
                <div key={article.itemId || article.notes[0].id} className={cn('group pb-2.5 pt-1', dense ? 'pl-[18px]' : 'pl-[38px] pr-5')}>
                  <div className="flex items-start gap-2">
                    <span className="min-w-0 flex-1">
                      <button
                        type="button"
                        disabled={!openArticle}
                        onClick={() => openArticle?.()}
                        className="block text-left leading-snug text-foreground enabled:hover:underline disabled:cursor-default"
                      >
                        {article.title}
                      </button>
                      <span className="mt-1 flex flex-wrap items-center gap-1 text-caption text-muted-foreground">
                        {article.questions.length > 0 && <span className="inline-flex items-center gap-0.5"><FeedNoteKindBadgeBlock kind="question" />{article.questions.length}</span>}
                        {article.comments.length > 0 && <span className="inline-flex items-center gap-0.5"><FeedNoteKindBadgeBlock kind="comment" />{article.comments.length}</span>}
                        {article.tags.map(tag => tag.tag && (
                          <TagLabelBlock key={tag.id} tag={tag.tag} />
                        ))}
                        <span className="min-w-0 truncate">{article.companies.length ? `${article.companies.slice(0, 3).map(c => c.ticker ?? c.name).join(' · ')} · ` : ''}{article.source.split(':')[0]}</span>
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                      {articleActions?.(article)}
                      {article.tags.length > 0 && (
                        <IconButtonBlock icon={X} label="Remove from here (the article’s questions and comments stay)" size="sm" onClick={() => { void removeFeedNotesOrch(article.tags.map(t => t.id)) }} />
                      )}
                    </span>
                  </div>
                  {[...article.questions, ...article.comments].map(note => (
                    <FeedNoteLineBlock key={note.id} note={note} className="mt-1.5 text-body text-foreground/80" />
                  ))}
                </div>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
