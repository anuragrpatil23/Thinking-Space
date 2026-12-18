import type { ComponentType } from 'react'
import PixelSprite from '@/components/lego_blocks/units/MoonPixelSpriteBlock'
import { CLAWD, CLAWD_ARM_L, CLAWD_ARM_R, CLAWD_EYELIDS, FLAG, spritePathsBlock, THINK_BUBBLE } from '@/services/lego_blocks/units/moonSpritesBlock'

/* Clawd, standing on the page itself, for the moments a page has nothing else to
   show (StateBlock): Home's Clawd drawn small, with no scene around him. Nothing
   here moves (docs/contracts/ENERGY.md), and every kind takes the same room, so
   one can replace another without a jump. The moon as a whole, for a page that
   is finished for the day, is MoonStillBlock. */

const PX = 4
const BUBBLE_PX = 5

export type ClawdMomentKindBlock =
  /** Nothing yet: he is thinking of it, so the page's own icon is in the bubble. */
  | 'thinking'
  /** All of it is done: his flag is up. */
  | 'done'
  /** Not there yet: he has nodded off. */
  | 'waiting'

/** The thought bubble in the page's own colours: a fine edge, and a fill that stands off the page a little. */
function ThoughtBlock({ icon: Icon, words }: { icon?: ComponentType<{ className?: string }>; words?: string }) {
  const [{ d }] = spritePathsBlock(THINK_BUBBLE)
  const columns = THINK_BUBBLE[0].length, rows = THINK_BUBBLE.length
  return (
    <div className="absolute left-[60px] top-0 text-foreground">
      <svg width={columns * BUBBLE_PX} height={rows * BUBBLE_PX} viewBox={`0 0 ${columns} ${rows}`} className="block overflow-visible">
        <path d={d} className="fill-border stroke-border" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <path d={d} className="fill-card dark:fill-secondary" shapeRendering="crispEdges" />
      </svg>
      <span className="absolute left-0 top-0 flex h-[25px] w-[55px] items-center justify-center text-label font-semibold">
        {Icon ? <Icon className="h-4 w-4" /> : words}
      </span>
    </div>
  )
}

export default function ClawdMomentBlock({ kind, icon }: { kind: ClawdMomentKindBlock; icon?: ComponentType<{ className?: string }> }) {
  return (
    <div aria-hidden className="relative h-[76px] w-[116px] shrink-0">
      <div className="absolute bottom-0 left-[12px] h-1 w-10 bg-foreground/10" />
      {kind === 'done' && <div className="absolute bottom-1 left-[72px]"><PixelSprite rows={FLAG} px={PX} /></div>}
      <div className="absolute bottom-1 left-0">
        <PixelSprite rows={CLAWD} px={PX} />
        {[CLAWD_ARM_L, CLAWD_ARM_R, ...(kind === 'waiting' ? [CLAWD_EYELIDS] : [])].map((rows, index) => (
          <div key={index} className="absolute left-0 top-0"><PixelSprite rows={rows} px={PX} /></div>
        ))}
      </div>
      {kind === 'thinking' && <ThoughtBlock icon={icon} />}
      {kind === 'waiting' && <ThoughtBlock words="z z z" />}
    </div>
  )
}
