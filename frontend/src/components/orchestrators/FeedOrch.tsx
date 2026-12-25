import { useCallback, useEffect, useState } from 'react'
import { usePageGroundBlock } from '@/components/lego_blocks/hooks/units/usePageGroundBlock'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { SlidersHorizontal } from 'lucide-react'
import { useMarkdownViewer } from '@/components/lego_blocks/hooks/useMarkdownViewer'
import RssArticleViewBlock from '@/components/lego_blocks/integrations/RssArticleViewBlock'
import RssFeedPanelBlock from '@/components/lego_blocks/integrations/RssFeedPanelBlock'
import { FeedThemeDigestViewBlock } from '@/components/lego_blocks/integrations/FeedThemeDigestViewBlock'
import type { RssThemeDigestEntryBlock } from '@/components/lego_blocks/integrations/RssDayListBlock'
import { useRssFeedsBlock } from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useNativeDetailScreenBlock } from '@/components/lego_blocks/hooks/shared/useNativeDetailScreenBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { loadRssItemByIdOrch, readRssFeedPreferencesOrch } from '@/services/orchestrators/rssFeedOrch'
import type { RssArticleNavStateBlock, RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { cn } from '@/lib/utils'

/* The Feed: everything the person follows, and the article they are reading beside it.

   This is the page every build has (`/feed`, reached from Home's feed tile). The owner's build
   shows the same list and reader inside its F9 tab instead (feedAddressBlock). `?rss=<item id>`
   opens that article. */

interface OpenArticleBlock {
  item: RssFeedItemBlock
  onItemUpdate: (updated: RssFeedItemBlock) => void
  onItemRemove: () => void
  presetTags: string[]
  tagColors: Record<string, string>
}

const NOTHING = () => {}

export default function FeedOrch() {
  const navigate = useNavigate()
  const ground = usePageGroundBlock('bg-paper')
  const { layout } = useUILayoutBlock()
  const { openFile } = useMarkdownViewer()
  const { feeds, preferences, hasFeedsConfigured } = useRssFeedsBlock()
  const phone = layout.mode === 'phone'
  const [article, setArticle] = useState<OpenArticleBlock | null>(null)
  const [digest, setDigest] = useState<RssThemeDigestEntryBlock | null>(null)
  const [nav, setNav] = useState<RssArticleNavStateBlock | null>(null)
  // On the iPhone an open article or digest is a step of the phone's navigation:
  // Back closes it. The reader has no close button there, so without the step
  // an open article could not be left.
  const articleScreen = useNativeDetailScreenBlock({ route: '/feed', shown: phone && article !== null, onBack: () => setArticle(null), seed: digest === null })
  const digestScreen = useNativeDetailScreenBlock({ route: '/feed', shown: phone && digest !== null, onBack: () => setDigest(null) })

  const [searchParams, setSearchParams] = useSearchParams()
  const itemFromRoute = searchParams.get('rss')
  useEffect(() => {
    if (!itemFromRoute) return
    let live = true
    void Promise.all([loadRssItemByIdOrch(itemFromRoute), readRssFeedPreferencesOrch()]).then(([item, prefs]) => {
      if (!live) return
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.delete('rss')
        return next
      }, { replace: true })
      if (item) articleScreen.open(() => setArticle({ item, onItemUpdate: NOTHING, onItemRemove: NOTHING, presetTags: prefs.presetTags, tagColors: prefs.tagColors }))
    })
    return () => { live = false }
  }, [itemFromRoute, setSearchParams, articleScreen])

  const openArticle = useCallback((item: RssFeedItemBlock, onItemUpdate: (updated: RssFeedItemBlock) => void, onItemRemove: () => void, presetTags: string[], tagColors: Record<string, string>) => {
    articleScreen.open(() => {
      setDigest(null)
      setArticle({ item, onItemUpdate, onItemRemove, presetTags, tagColors })
    })
  }, [articleScreen])
  const openDigest = useCallback((entry: RssThemeDigestEntryBlock) => {
    digestScreen.open(() => {
      setArticle(null)
      setDigest(entry)
    })
  }, [digestScreen])
  // The digest stays under an article opened from it, so closing the article returns to it
  const openFromDigest = useCallback((item: RssFeedItemBlock) => {
    articleScreen.open(() => setArticle({ item, onItemUpdate: NOTHING, onItemRemove: NOTHING, presetTags: preferences?.presetTags ?? [], tagColors: preferences?.tagColors ?? {} }))
  }, [preferences, articleScreen])

  const reader = article ? (
    // Not keyed by article: the reader stays mounted, so stepping to the next one is immediate
    <RssArticleViewBlock
      item={article.item}
      onClose={articleScreen.close}
      onItemUpdate={(updated) => {
        setArticle(prev => (prev ? { ...prev, item: updated } : null))
        article.onItemUpdate(updated)
      }}
      onMoved={(newPath) => {
        article.onItemRemove()
        setArticle(null)
        openFile(newPath, { mode: 'view' })
      }}
      presetTags={article.presetTags}
      tagColors={article.tagColors}
      nav={nav}
      appearance={phone ? 'native' : 'reading'}
      sourceLabel={feeds.find(f => f.feedId === article.item.feedId)?.feedTitle}
    />
  ) : digest ? (
    <FeedThemeDigestViewBlock entry={digest} feeds={feeds} onOpenItem={openFromDigest} onClose={digestScreen.close} />
  ) : null

  // On a phone the open article is the next screen. In the same place of the same tree as beside the list: an iPad's
  // window made narrow and wide again keeps the reader, and where one was in the article.
  const isReaderAlone = phone && reader !== null

  const list = (
    <RssFeedPanelBlock
      appearance={phone ? 'native' : 'reading'}
      // The iPhone: the panel draws the whole screen, its large title included
      phoneTitle={phone ? { title: 'Feed', menuEntries: [{ key: 'sources', label: 'Sources…', onClick: () => navigate('/settings?tab=rss') }] } : undefined}
      onOpenArticle={openArticle}
      onNavStateChange={setNav}
      articleOpen={article !== null}
      onClose={() => setArticle(null)}
      // The bars of the list that stay in sight are paper, as the page is
      className={cn('h-full', !phone && ground === 'bg-background' && '[--paper:var(--background)]')}
      onOpenDigest={openDigest}
      activeDigestKey={article ? null : digest?.key ?? null}
    />
  )

  return (
    <div data-ltm-corner-paper={isReaderAlone ? undefined : 'page'} className={isReaderAlone ? 'ltm-page-push-in h-full min-h-0' : cn('flex h-full min-h-0 flex-col', ground)}>
      {!phone && <header className="flex min-h-[52px] shrink-0 items-center justify-between gap-x-4 border-b border-border py-2 pl-7 pr-5">
        <h1 className="min-w-0 text-heading font-bold leading-tight tracking-tight">Feed</h1>
        <Button variant="outline" onClick={() => navigate('/settings?tab=rss')}>
          <SlidersHorizontal />
          Edit sources
        </Button>
      </header>}
      <div className={cn('min-h-0', isReaderAlone ? 'h-full' : 'flex-1', !phone && '[container-type:inline-size]')}>
        <div data-reading={Boolean(reader)} className={phone ? 'h-full min-h-0' : 'ltm-list-beside-page grid h-full grid-cols-[clamp(480px,50%,620px)_minmax(0,1fr)] [@container(max-width:700px)]:grid-cols-[320px_minmax(0,1fr)]'}>
          {!isReaderAlone && list}
          {/* An article can be a web page, which is square: it is cut here, where it stands. */}
          {(!phone || reader) && (
            <div data-ltm-corner-paper={phone ? undefined : 'page'} className={phone ? 'h-full min-h-0' : 'min-h-0 min-w-0 overflow-hidden border-l border-border'}>
              {/* With nothing followed yet, the list's side says what to do. */}
              {reader ?? ((hasFeedsConfigured || feeds.length > 0) && <EmptyStateBlock fill icon={APP_ICONS.feed} title="Pick an article on the left" />)}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
