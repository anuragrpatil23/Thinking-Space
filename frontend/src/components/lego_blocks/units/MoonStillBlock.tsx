import MoonClawdBlock from '@/components/lego_blocks/units/MoonClawdBlock'
import PixelSprite from '@/components/lego_blocks/units/MoonPixelSpriteBlock'
import MoonSurfaceBlock, { MOON_NIGHT_SKY_BLOCK, MOON_SURFACE_WIDTH_BLOCK } from '@/components/lego_blocks/units/MoonSurfaceBlock'
import { ASTRONAUT, ASTRONAUT_ARM_L, ASTRONAUT_ARM_R, FLAG } from '@/services/lego_blocks/units/moonSpritesBlock'

/* Home's moon as a still picture, for a page with nothing to do on it: the same
   figures in the same places, under a night sky of its own so it reads the same
   in every theme. Nothing in it moves (docs/contracts/ENERGY.md); for the living
   scene there is MoonSceneBlock, which belongs to Home. */

/** Across, down, and how bright. */
const STARS = [[40, 38, 0.8], [92, 82, 0.5], [140, 28, 0.9], [318, 40, 0.7], [372, 86, 0.5], [404, 30, 0.9], [66, 128, 0.5], [270, 22, 0.6], [196, 66, 0.5]]

export default function MoonStillBlock() {
  return (
    <div role="img" aria-label="An astronaut and Clawd standing on the moon" className="relative h-[220px] w-[440px] max-w-full overflow-hidden rounded-2xl" style={{ background: MOON_NIGHT_SKY_BLOCK }}>
      <div className="absolute bottom-0 left-1/2 h-full" style={{ width: MOON_SURFACE_WIDTH_BLOCK, marginLeft: -MOON_SURFACE_WIDTH_BLOCK / 2 }}>
        <svg width="440" height="220" aria-hidden className="absolute left-10 top-0">
          {STARS.map(([x, y, opacity]) => <rect key={x} x={x} y={y} width="3" height="3" fill="#f1f5f9" opacity={opacity} />)}
        </svg>
        <MoonSurfaceBlock />
        <div className="absolute" style={{ left: 250, bottom: 62 }}><PixelSprite rows={FLAG} px={4} /></div>
        <div className="absolute" style={{ left: 140, bottom: 52 }}>
          <PixelSprite rows={ASTRONAUT} />
          <div className="absolute left-0 top-0"><PixelSprite rows={ASTRONAUT_ARM_L} /></div>
          <div className="absolute left-0 top-0"><PixelSprite rows={ASTRONAUT_ARM_R} /></div>
        </div>
        <MoonClawdBlock anim="none" idle={false} style={{ position: 'absolute', left: 312, bottom: 48 }} />
      </div>
    </div>
  )
}
