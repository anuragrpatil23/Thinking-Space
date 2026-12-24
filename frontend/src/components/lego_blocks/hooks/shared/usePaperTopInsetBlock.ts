import { useClaimInFrontBlock } from '@/components/lego_blocks/hooks/shared/useClaimInFrontBlock'
import { claimPageTopInsetBlock } from '@/services/lego_blocks/units/pageTopInsetBlock'

const claimPaperBlock = () => claimPageTopInsetBlock('paper')

/**
 * On the iPhone a document is one sheet from the clock down: while `shown`, the strip the shell
 * reserves there takes the paper's colour, else it stood as a grey band above the page. Given back
 * when another tab comes to the front: `shown` is the pane's word, which knows only its own tab, and
 * night Home had a note's white behind its clock (2026-12-25).
 */
export function usePaperTopInsetBlock(shown: boolean): void {
  useClaimInFrontBlock(shown, claimPaperBlock)
}
