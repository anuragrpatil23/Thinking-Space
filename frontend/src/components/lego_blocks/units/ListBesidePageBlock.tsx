import type { ReactNode } from 'react'
import { KeptLayerBlock } from '@/components/lego_blocks/units/KeptLayerBlock'
import { cn } from '@/lib/utils'

/**
 * A list, and what was opened from it: beside each other, and on a phone one at a time.
 *
 * On the phone the list stays underneath, hidden and still, while something is open: Back finds it where it was. It was
 * taken away and made anew, and the reels began again at their first card. Both stand in the same place of the same tree
 * at every width, so an iPad's window made narrow and wide again keeps them, and where one was in each.
 */
export default function ListBesidePageBlock({ phone, list, page, empty }: {
  phone: boolean
  list: ReactNode
  /** What is open, if anything is. */
  page: ReactNode
  /** In its place while nothing is open. A phone shows the list then. */
  empty: ReactNode
}) {
  const isOpen = Boolean(page)
  return (
    <div data-reading={isOpen} className={phone ? 'relative h-full min-h-0' : 'ltm-list-beside-page grid h-full grid-cols-[clamp(480px,50%,620px)_minmax(0,1fr)] [@container(max-width:700px)]:grid-cols-[320px_minmax(0,1fr)]'}>
      <KeptLayerBlock active={!(phone && isOpen)} className={cn('min-h-0 min-w-0', phone && 'absolute inset-0')}>{list}</KeptLayerBlock>
      {(!phone || isOpen) && (
        // What is open can be a web page, which is square: it is cut here, where it stands.
        <div data-ltm-corner-paper={phone ? undefined : 'page'} className={phone ? 'h-full min-h-0' : 'min-h-0 min-w-0 overflow-hidden border-l border-border'}>
          {page || empty}
        </div>
      )}
    </div>
  )
}
