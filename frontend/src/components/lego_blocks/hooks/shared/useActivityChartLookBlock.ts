import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useTextGrowthBlock } from '@/components/lego_blocks/hooks/shared/useTextGrowthBlock'
import { CHART_GUTTER_PX } from '@/components/lego_blocks/units/aiActivityColorsBlock'

/** What the AI activity charts are drawn with: light or dark, how far their words have grown, and the room beside the plot those words need. */
export function useActivityChartLookBlock() {
  const { hostRef, isDark } = useDarkModeClassBlock()
  const grown = useTextGrowthBlock().small
  return { hostRef, isDark, grown, gutter: CHART_GUTTER_PX * grown }
}
