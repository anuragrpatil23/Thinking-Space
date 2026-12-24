import { useClaimInFrontBlock } from '@/components/lego_blocks/hooks/shared/useClaimInFrontBlock'
import { claimDarkTopBlock } from '@/services/lego_blocks/units/topChromeAppearanceBlock'

/** This page is dark under the clock, for as long as it is the page in front. */
export function useDarkTopBlock(isDark: boolean): void {
  useClaimInFrontBlock(isDark, claimDarkTopBlock)
}
