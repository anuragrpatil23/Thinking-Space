import type { CanvasThemeTokens } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import Starfield from '@/components/lego_blocks/units/StarfieldBlock'

const PAGE_CORNERS = 'var(--ltm-page-corners, 0)'

/**
 * What lies behind a canvas's board: its ground, and the stars at night. It takes the page's round
 * corners by itself: a round clip on the canvas would cost what themes/page-corners.css says.
 */
export default function CanvasSkyBlock({ theme }: { theme: CanvasThemeTokens }) {
  return (
    <div style={{ position: 'absolute', inset: 0, borderRadius: PAGE_CORNERS, background: theme.outerBg }} aria-hidden>
      {theme.showNebula && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: PAGE_CORNERS,
            backgroundImage: theme.nebulaGradient,
          }}
        />
      )}
      {theme.showStars && <Starfield starColor={theme.starColor} />}
      {theme.vignetteGradient && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: PAGE_CORNERS,
            background: theme.vignetteGradient,
          }}
        />
      )}
    </div>
  )
}
