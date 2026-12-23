import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useMemo } from 'react'
import { Layers, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { RssThemeDigestEntryBlock } from '@/components/lego_blocks/integrations/RssDayListBlock'
import { rssOutletNameBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { rssItemReadableBlock, type RssFeedItemBlock, type RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'

/** One distilled point, its outlets split off the "[A, B]" it ends with. */
function pointPartsBlock(line: string): { text: string; outlets: string | null } {
  const m = /^(.*?)\s*\[([^\]]+)\]\s*$/.exec(line)
  return m ? { text: m[1], outlets: m[2] } : { text: line, outlets: null }
}

/**
 * A theme's digest from the sources outside the reading list, opened beside
 * the list like an article: the points they add, which of the reader's topics
 * they also carried, and every article behind it, each one opening in the
 * reader.
 */
export function FeedThemeDigestViewBlock({ entry, feeds, onOpenItem, onClose }: {
  entry: RssThemeDigestEntryBlock
  feeds: RssFeedResultBlock[]
  onOpenItem: (item: RssFeedItemBlock) => void
  onClose: () => void
}) {
  const { digest, theme } = entry
  const points = (digest.note ?? '').split('\n').map(l => l.replace(/^-\s*/, '').trim()).filter(Boolean).map(pointPartsBlock)
  // The articles behind it, newest first, from whichever feed holds each
  const articles = useMemo(() => {
    const byId = new Map<string, { item: RssFeedItemBlock; source: string }>()
    for (const feed of feeds) for (const item of feed.items) if (!byId.has(item.id)) byId.set(item.id, { item, source: feed.feedTitle })
    return digest.itemIds.map(id => byId.get(id)).filter((x): x is { item: RssFeedItemBlock; source: string } => Boolean(x))
      .sort((a, b) => Date.parse(b.item.pubDate ?? '') - Date.parse(a.item.pubDate ?? ''))
  }, [feeds, digest.itemIds])
  const section = 'text-label font-medium text-muted-foreground'

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-start gap-3 border-b-[0.5px] border-border/60 px-5 py-4">
        <Layers className="mt-1 h-4 w-4 shrink-0 text-tone-violet-vivid" />
        <div className="min-w-0 flex-1">
          <h2 className="text-section font-semibold leading-snug">{theme}</h2>
          <p className="mt-0.5 text-label text-muted-foreground">
            {digest.itemIds.length} {digest.itemIds.length === 1 ? 'article' : 'articles'} from {digest.sources.length} {digest.sources.length === 1 ? 'outlet' : 'outlets'} the AI read beyond your reading list
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted-foreground/70 hover:bg-muted hover:text-foreground/80">
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 text-reading leading-relaxed">
        {points.length > 0 && (
          <section>
            <p className={section}>What they add</p>
            <ul className="mt-2 space-y-2.5">
              {points.map((p, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-tone-violet-vivid/80" aria-hidden />
                  <span className="min-w-0">
                    <span className="text-foreground/90">{p.text}</span>
                    {p.outlets && <span className="ml-1.5 whitespace-nowrap text-label text-muted-foreground">{p.outlets}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {digest.cited.length > 0 && (
          <section>
            <p className={section}>Your topics, also carried by</p>
            <ul className="mt-2 divide-y divide-border">
              {digest.cited.map(c => (
                <li key={c.topic} className="flex items-baseline gap-3 py-1.5">
                  <span className="min-w-0 flex-1 text-foreground/90">{c.topic}</span>
                  <span className="shrink-0 text-right text-label text-muted-foreground">{c.sources.map(rssOutletNameBlock).join(', ')}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {articles.length > 0 && (
          <section>
            <p className={section}>The articles · {articles.length}</p>
            <ul className="mt-1.5">
              {articles.map(({ item, source }) => {
                const headline = !rssItemReadableBlock(item)
                const point = item.aiSummary?.text.split('\n').find(Boolean)?.replace(/^-\s*/, '')
                return (
                  <li key={item.id}>
                    <button type="button" onClick={() => onOpenItem(item)} className="-mx-2 block w-[calc(100%+1rem)] rounded-md px-2 py-2 text-left hover:bg-muted">
                      <span className="block font-medium leading-snug text-foreground">{item.title || '(Untitled)'}</span>
                      {point && !headline && <span className="mt-0.5 block text-label leading-snug text-muted-foreground line-clamp-2">{point}</span>}
                      <span className="mt-1 flex items-center gap-1.5 text-caption text-muted-foreground">
                        <span className="truncate">{rssOutletNameBlock(source)}</span>
                        {item.pubDate && <span>· {new Date(item.pubDate).toLocaleTimeString(appLocaleBlock(), { hour: 'numeric', minute: '2-digit' })}</span>}
                        {headline && <span className={cn('rounded px-1 py-px text-micro font-medium', 'bg-muted text-muted-foreground')}>Headline only</span>}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
