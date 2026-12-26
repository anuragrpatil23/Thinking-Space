import { lazy, Suspense, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { MadeOfPanelContextBlock, type MadeOfOwnerBlock, type MadeOfPanelBlock } from '@/components/lego_blocks/hooks/units/useMadeOfPanelBlock'
import { SheetFrameBlock } from '@/components/lego_blocks/units/SheetFrameBlock'
import { MadeOfStepsBlock } from '@/components/lego_blocks/units/ui/MadeOfStepsBlock'
import { ResizablePaneBlock } from '@/components/lego_blocks/units/ui/ResizablePaneBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import type { MadeOfPressBlock, MadeOfStepBlock } from '@/services/lego_blocks/units/madeOfBlock'

const MadeOfPapersBlock = lazy(() => import('@/components/lego_blocks/integrations/MadeOfPapersBlock'))

const LABEL = 'What makes this up'
/** A window narrower than this has no room for the page and the panel side by side. */
const BESIDE_FROM = 1000

/**
 * The panel at the side of a workspace that says what a figure is made of, all the way down to the paper behind it.
 * The page stays usable beside it; on a phone and in a narrow window it lies over the page. The frame draws `panel`
 * at its right, and `within` round the page, whose figures then find it.
 */
export function useMadeOfPanelHostBlock(tab?: string): { panel: ReactNode; within: (page: ReactNode) => ReactNode } {
  const { isPhone } = useTabLayoutBlock()
  const [shown, setShown] = useState<{ root: () => MadeOfStepBlock; path: MadeOfPressBlock[]; opened: number } | null>(null)
  const owner = useRef<MadeOfOwnerBlock | null>(null)
  const opened = useRef(0)
  const host = useMemo<MadeOfPanelBlock>(() => ({
    isOpen: () => owner.current !== null,
    open: (next, root, path = []) => {
      const before = owner.current
      owner.current = next
      if (before && before !== next) before.onClose()
      opened.current += 1
      setShown({ root, path, opened: opened.current })
    },
    follow: (one, root) => { if (owner.current === one) setShown(now => now && { ...now, root }) },
    leave: (one) => { if (owner.current === one) { owner.current = null; setShown(null) } },
  }), [])
  const close = () => { const before = owner.current; owner.current = null; setShown(null); before?.onClose() }

  const steps = shown && <MadeOfStepsBlock key={shown.opened} root={shown.root} startAt={shown.path} drawPapers={papers => <Suspense fallback={<LoadingStateBlock />}><MadeOfPapersBlock papers={papers} tab={tab} /></Suspense>} onClose={close} />
  const panel = steps && (isPhone || window.innerWidth < BESIDE_FROM
    ? <SheetFrameBlock sheetKey="made-of" defaultWidth={480} onClose={close} ariaLabel={LABEL} className="max-sm:!w-full max-sm:border-l-0">{steps}</SheetFrameBlock>
    : <ResizablePaneBlock paneId="made-of" label={LABEL} defaultWidth={440}>{steps}</ResizablePaneBlock>)
  return { panel, within: page => <MadeOfPanelContextBlock.Provider value={host}>{page}</MadeOfPanelContextBlock.Provider> }
}
