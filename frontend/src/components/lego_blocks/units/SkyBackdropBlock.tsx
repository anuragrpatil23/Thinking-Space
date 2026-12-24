import Starfield from '@/components/lego_blocks/units/StarfieldBlock'
import type { CanvasThemeTokens } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'

/** Home's sky, behind a page that is not the board: it stays while the page scrolls over it. */
export default function SkyBackdropBlock({ theme }: { theme: CanvasThemeTokens }) {
  return (
    <div className="ltm-page-fixed-bg-anchor">
      <div className="ltm-page-fixed-bg-canvas">
        <div className="ltm-page-fixed-bg-picture" style={{ background: theme.outerBg }}>
          {theme.showNebula && <div className="absolute inset-0" style={{ backgroundImage: theme.nebulaGradient }} />}
          {/* The theme's star colour, as on the board: Starfield's own is charcoal, black specks on the paper sky. */}
          {theme.showStars && <Starfield starColor={theme.starColor} />}
          {theme.vignetteGradient && <div className="absolute inset-0" style={{ background: theme.vignetteGradient }} />}
        </div>
      </div>
    </div>
  )
}
