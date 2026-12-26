import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useMadeOfPanelBlock } from '@/components/lego_blocks/hooks/units/useMadeOfPanelBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { MADE_OF_LINE_CLASS_BLOCK, MadeOfStepsBlock } from '@/components/lego_blocks/units/ui/MadeOfStepsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { cn } from '@/lib/utils'
import type { MadeOfPressBlock, MadeOfStepBlock } from '@/services/lego_blocks/units/madeOfBlock'
import type { OverlayAnchorBlock } from '@/services/lego_blocks/units/placeOverlayBlock'

/**
 * What a figure is made of, or the whole of one row, in a card beside it; on a phone from the bottom. Its button takes
 * it to the panel at the side of the workspace, and while that is open, what is opened next goes there at once.
 * Whoever draws this keeps it drawn meanwhile: the panel shows what `root` makes now, and goes when this goes.
 */
export function MadeOfCardBlock({ root, of, anchor, isLook = false, onClose }: {
  root: () => MadeOfStepBlock
  /** Which thing it is: another one starts from its top. */
  of: string
  anchor: RefObject<Element | null> | OverlayAnchorBlock
  /** Beside rows that the arrow keys go on moving through: it leaves them the focus. */
  isLook?: boolean
  onClose: () => void
}) {
  const { isPhone } = useTabLayoutBlock()
  const panel = useMadeOfPanelBlock()
  const [isInPanel, setInPanel] = useState(() => panel?.isOpen() ?? false)
  const owner = useRef({ onClose })
  const path = useRef<MadeOfPressBlock[]>([])
  const now = useRef(root)
  useLayoutEffect(() => { owner.current.onClose = onClose; now.current = root })
  useEffect(() => {
    if (!isInPanel) return
    panel?.open(owner.current, now.current, path.current)
    path.current = []
  }, [isInPanel, panel, of])
  useEffect(() => { if (isInPanel) panel?.follow(owner.current, root) }, [isInPanel, panel, root])
  useEffect(() => { const mine = owner.current; return () => panel?.leave(mine) }, [panel])
  if (isInPanel) return null
  const step = root()
  return (
    <PopoverBlock anchor={anchor} onClose={onClose} label={step.rows ? `What makes up ${step.title}` : 'Quick look'} width={Math.min(380, window.innerWidth - 24)} align={isLook ? 'center' : 'end'} focusIn={isLook ? 'never' : undefined} asSheet={isPhone} scroll={false} maxHeight={() => Math.min(520, window.innerHeight * 0.7)} className="rounded-panel">
      <MadeOfStepsBlock key={of} root={root} onClose={onClose} onPanel={panel ? (at) => { path.current = at; setInPanel(true) } : undefined} />
    </PopoverBlock>
  )
}

/** A figure outside a table's cells (a page's strip of figures) that opens what it is made of with a click. */
export function MadeOfFigureBlock({ madeOf, children }: { madeOf: () => MadeOfStepBlock; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null)
  const [isOpen, setOpen] = useState(false)
  return (
    <>
      <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={isOpen} title="What makes this up" onClick={(event) => { event.stopPropagation(); setOpen(!isOpen) }} className={cn('ltm-touch-reach rounded text-left [font:inherit] [letter-spacing:inherit]', MADE_OF_LINE_CLASS_BLOCK, 'hover:decoration-foreground', FOCUS_RING_CLASS_BLOCK)}>{children}</button>
      {isOpen && <MadeOfCardBlock of="figure" root={madeOf} anchor={button} onClose={() => setOpen(false)} />}
    </>
  )
}
