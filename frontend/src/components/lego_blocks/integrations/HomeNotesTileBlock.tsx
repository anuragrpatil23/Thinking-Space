import { HOME_TILE_SHADOW_BLOCK } from '@/components/lego_blocks/units/HomeTileBlock'
import WidgetCardBlock from '@/components/lego_blocks/units/WidgetCardBlock'
import type { CanvasThemeTokens } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'

/** The canvas's "Latest notes" on the iPhone's Home. How tall it is, and so how many notes it names, is what the
 *  screen has room for (`--notes-tall`, homeTilesFitBlock). Its code and its reading wait for the first touch. */
export default function HomeNotesTileBlock({ theme, isSeen, onOpen }: {
  theme: CanvasThemeTokens
  isSeen: boolean
  onOpen: (address: string) => void
}) {
  return (
    <div
      className="ltm-home-notes col-span-2 overflow-hidden"
      style={{
        borderRadius: 22,
        background: theme.anchorPanelBg,
        border: `1px solid ${theme.anchorPanelBorder}`,
        boxShadow: HOME_TILE_SHADOW_BLOCK,
      }}
    >
      <WidgetCardBlock widgetId="latest-notes" name="Latest notes" width={370} height={202} isSeen={isSeen} isDark={theme.isDark} open={onOpen} withoutToday />
    </div>
  )
}
