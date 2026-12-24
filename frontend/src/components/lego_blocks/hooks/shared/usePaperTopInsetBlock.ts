import { useEffect } from 'react'
import { claimPageTopInsetBlock } from '@/services/lego_blocks/units/pageTopInsetBlock'

/**
 * On the iPhone a document is one sheet from the clock down: while `shown`, the strip the shell
 * reserves there takes the paper's colour, else it stood as a grey band above the page. Given back
 * when the pane is no longer in front, since document panes stay mounted behind it.
 */
export function usePaperTopInsetBlock(shown: boolean): void {
  useEffect(() => (shown ? claimPageTopInsetBlock('paper') : undefined), [shown])
}
