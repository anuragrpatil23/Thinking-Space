import { Fragment, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { UNSAFE_LocationContext as LocationContext } from 'react-router-dom'
import { useMadeOfPapersBlock, type DrawMadeOfPapersBlock } from '@/components/lego_blocks/hooks/units/useMadeOfPapersBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { SheetFrameBlock } from '@/components/lego_blocks/units/SheetFrameBlock'
import { MADE_OF_LINE_CLASS_BLOCK, MadeOfStepsBlock } from '@/components/lego_blocks/units/ui/MadeOfStepsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { cn } from '@/lib/utils'
import type { MadeOfPlaceBlock, MadeOfPressBlock, MadeOfStepBlock } from '@/services/lego_blocks/units/madeOfBlock'
import type { OverlayAnchorBlock } from '@/services/lego_blocks/units/placeOverlayBlock'

/** Where the page is; null outside a router. A page kept behind another keeps its own. */
function useAddress(): string | null {
  const here = useContext(LocationContext) as { location?: { pathname: string; search: string } } | null
  return here?.location ? `${here.location.pathname}${here.location.search}` : null
}

/** Outside a workspace's frame: only what the tab draws itself. */
const drawOwnPapers: DrawMadeOfPapersBlock = papers => papers.map(paper => <Fragment key={paper.id}>{paper.draw?.()}</Fragment>)

/**
 * What a figure is made of, or the whole of one row, in a card beside it; on a phone from the bottom. Its button opens
 * the same as a panel over the page, from the right, with room for the papers behind it.
 */
export function MadeOfCardBlock({ root, of, anchor, opensIn = 'card', isLook = false, onClose }: {
  root: () => MadeOfStepBlock
  /** Which thing it is: another one starts from its top. */
  of: string
  anchor: RefObject<Element | null> | OverlayAnchorBlock
  opensIn?: MadeOfPlaceBlock
  /** Beside rows that the arrow keys go on moving through: it leaves them the focus. */
  isLook?: boolean
  onClose: () => void
}) {
  const { isPhone } = useTabLayoutBlock()
  const drawPapers = useMadeOfPapersBlock() ?? drawOwnPapers
  /** Open as a panel, from the way down that was gone in the card. */
  const [panelAt, setPanelAt] = useState<MadeOfPressBlock[] | null>(opensIn === 'panel' ? [] : null)
  // A page that stays while its address changes has gone to another place: what was asked of the last one goes.
  const address = useAddress()
  const openedAt = useRef(address)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => { if (address !== openedAt.current) close.current() }, [address])
  if (panelAt) {
    return (
      <SheetFrameBlock sheetKey="made-of" defaultWidth={860} onClose={onClose} ariaLabel="What makes this up" className="max-sm:!w-full max-sm:border-l-0">
        <MadeOfStepsBlock key={of} root={root} startAt={panelAt} drawPapers={drawPapers} onClose={onClose} />
      </SheetFrameBlock>
    )
  }
  const step = root()
  return (
    <PopoverBlock anchor={anchor} onClose={onClose} label={step.rows ? `What makes up ${step.title}` : 'Quick look'} width={Math.min(380, window.innerWidth - 24)} align={isLook ? 'center' : 'end'} focusIn={isLook ? 'never' : undefined} asSheet={isPhone} scroll={false} maxHeight={() => Math.min(520, window.innerHeight * 0.7)} className="rounded-panel">
      <MadeOfStepsBlock key={of} root={root} onClose={onClose} onPanel={setPanelAt} />
    </PopoverBlock>
  )
}

/** A figure outside a table's cells (a page's strip of figures) that opens what it is made of with a click. */
export function MadeOfFigureBlock({ madeOf, opensIn, children }: { madeOf: () => MadeOfStepBlock; opensIn?: MadeOfPlaceBlock; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null)
  const [isOpen, setOpen] = useState(false)
  return (
    <>
      <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={isOpen} title="What makes this up" onClick={(event) => { event.stopPropagation(); setOpen(!isOpen) }} className={cn('ltm-touch-reach rounded text-left [font:inherit] [letter-spacing:inherit]', MADE_OF_LINE_CLASS_BLOCK, 'hover:decoration-foreground', FOCUS_RING_CLASS_BLOCK)}>{children}</button>
      {isOpen && <MadeOfCardBlock of="figure" root={madeOf} anchor={button} opensIn={opensIn} onClose={() => setOpen(false)} />}
    </>
  )
}
