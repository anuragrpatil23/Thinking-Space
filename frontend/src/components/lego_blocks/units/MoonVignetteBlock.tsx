import type { ComponentType } from 'react'
import PixelSprite from '@/components/lego_blocks/units/MoonPixelSpriteBlock'
import { MOON_NIGHT_SKY_BLOCK } from '@/components/lego_blocks/units/MoonSurfaceBlock'
import { CLAWD, CLAWD_ARM_L, CLAWD_ARM_R, CLAWD_EYELIDS, FLAG, SLEEP_Z, THINK_BUBBLE } from '@/services/lego_blocks/units/moonSpritesBlock'

/* A postcard from Home's moon, for the moments a page has nothing else to show
   (StateBlock): the same Clawd on the same ground, drawn small. Nothing in it
   moves (docs/contracts/ENERGY.md). The whole scene, for a page that is finished
   for the day, is MoonStillBlock. */

/** Across, down, and how bright. */
const STARS = [[16, 18, 0.8], [38, 44, 0.5], [60, 14, 0.6], [166, 12, 0.8], [160, 52, 0.5]]
const PX = 3

export type MoonVignetteKindBlock =
  /** Nothing yet: he is thinking of it, so the page's own icon is in the bubble. */
  | 'thinking'
  /** All of it is done: his flag is up. */
  | 'done'
  /** Not there yet: he has nodded off. */
  | 'waiting'

export default function MoonVignetteBlock({ kind, icon: Icon }: { kind: MoonVignetteKindBlock; icon?: ComponentType<{ className?: string }> }) {
  return (
    <div aria-hidden className="relative h-24 w-44 shrink-0 overflow-hidden rounded-panel" style={{ background: MOON_NIGHT_SKY_BLOCK }}>
      <svg width="176" height="96" className="absolute inset-0">
        {STARS.map(([x, y, opacity]) => <rect key={x} x={x} y={y} width="2" height="2" fill="#f1f5f9" opacity={opacity} />)}
        {/* Home's ground, flatter, so that it reaches both edges and its craters lie on it. */}
        <ellipse cx="88" cy="132" rx="150" ry="60" fill="#3f4459" />
        <ellipse cx="88" cy="134" rx="148" ry="59" fill="#4a4f66" />
        <ellipse cx="30" cy="88" rx="10" ry="3" fill="#343950" />
        <ellipse cx="150" cy="86" rx="8" ry="2.5" fill="#343950" />
      </svg>
      {kind === 'done' && <div className="absolute" style={{ left: 114, bottom: 16 }}><PixelSprite rows={FLAG} px={4} /></div>}
      <div className="absolute" style={{ left: 58, bottom: 15 }}>
        <PixelSprite rows={CLAWD} px={PX} />
        {[CLAWD_ARM_L, CLAWD_ARM_R, ...(kind === 'waiting' ? [CLAWD_EYELIDS] : [])].map((rows, index) => (
          <div key={index} className="absolute left-0 top-0"><PixelSprite rows={rows} px={PX} /></div>
        ))}
      </div>
      {kind === 'thinking' && (
        <div className="absolute" style={{ left: 100, top: 14 }}>
          <PixelSprite rows={THINK_BUBBLE} px={5} />
          {Icon && <span className="absolute left-0 top-0 flex h-[25px] w-[55px] items-center justify-center" style={{ color: '#1e293b' }}><Icon className="h-4 w-4" /></span>}
        </div>
      )}
      {kind === 'waiting' && [[104, 34, 2], [116, 20, 3]].map(([left, top, px]) => (
        <div key={left} className="absolute" style={{ left, top }}><PixelSprite rows={SLEEP_Z} px={px} /></div>
      ))}
    </div>
  )
}
