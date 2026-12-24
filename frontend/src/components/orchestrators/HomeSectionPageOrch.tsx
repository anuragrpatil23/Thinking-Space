import { cn } from '@/lib/utils'
import { useNavigate } from 'react-router-dom'
import AiActivityPanelBlock from '@/components/lego_blocks/integrations/AiActivityPanelBlock'
import ThisWeekDigestBlock from '@/components/lego_blocks/integrations/ThisWeekDigestBlock'
import HomeBoardFeedBlock from '@/components/lego_blocks/integrations/HomeBoardFeedBlock'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import { PageBarBlock } from '@/components/lego_blocks/units/ui/PageBarBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import {
  HOME_SECTION_PAGES_BLOCK,
  type HomeSectionBlock,
} from '@/services/lego_blocks/units/homeSectionPagesBlock'

/**
 * One of Home's long sections as a full-screen page rather than a card in
 * Home's scroll.
 *
 * On an iPhone a card frame cost about a fifth of the screen's width (page
 * margin plus card padding, both sides) and put a long document inside a box
 * inside Home's own long scroll. Here the same block runs edge to edge under
 * the shared large-title bar, and Home keeps only a tile that opens it.
 *
 * The scroller is this page's own element, not the shell's: the large-title
 * bar is `position: sticky` and needs its parent to be what scrolls. It also
 * pads its own bottom — nothing reserves room for the floating dock.
 */
export default function HomeSectionPageOrch({ section }: { section: HomeSectionBlock }) {
  const navigate = useNavigate()
  const { isPhone } = useTabLayoutBlock()
  const title = HOME_SECTION_PAGES_BLOCK[section].title
  // The native chrome shows a back arrow while a handler is registered; these
  // pages are always one step below Home.
  useNativeBackHandlerBlock({ active: true, route: '/', onBack: () => navigate('/') })

  return (
    <div data-ltm-corner-paper="page" className="flex h-full min-h-0 w-full bg-background">
      <div className="w-full flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]">
        {/* A list in the middle of a wide window; the charts of AI activity use all of it. */}
        <div className={cn('mx-auto w-full', section !== 'ai-activity' && 'max-w-[1080px]')}>
          <PageBarBlock title={title} ground="bg-background">
          {/* The phone's back arrow floats in the first 44pt, and its titles are iOS's large ones. */}
          <HeadingBlock level="page" size={isPhone ? 'large' : undefined} className={isPhone ? 'mb-2 px-4 pt-11' : 'mb-0 px-7 pt-6'}>{title}</HeadingBlock>
          <div className={isPhone ? 'px-4 pt-3' : 'px-7 pt-3'}>
            {section === 'ai-activity' && <AiActivityPanelBlock surface="page" enableManualSessions />}
            {section === 'worked-on' && <ThisWeekDigestBlock surface="page" />}
            {section === 'board' && <HomeBoardFeedBlock surface="page" />}
          </div>
          </PageBarBlock>
        </div>
      </div>
    </div>
  )
}
