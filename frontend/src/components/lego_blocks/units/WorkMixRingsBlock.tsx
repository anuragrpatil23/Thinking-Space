import {
  WORK_MIX_MAX_LAPS_BLOCK,
  type WorkMixCellBlock,
  type WorkMixSegmentBlock,
} from '@/services/lego_blocks/units/aiActivityWorkMixBlock'
import { chartPartsBlock, HEATMAP_SCALE_BLOCK, towardsBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { projectKindChannelsBlock, type ProjectKindBlock } from '@/services/lego_blocks/units/projectKindBlock'

// A day by kind of work, as activity rings: a centre disc for thinking, then a
// ring for each kind that competes with it. Colour and place both say the kind.

/** Outermost first. */
const RING_KINDS = ['building', 'other', 'maintenance'] as const
type RingKind = (typeof RING_KINDS)[number]

/** Hairlines, flush with each other and with the disc: the day reads as one
 *  mark banded at its rim. Place separates the rings, not weight, so the stroke
 *  only has to survive a screen that is not retina. */
const STROKE_PX = 1.5

/** How much of a lap is spent easing into the tone below, at each end: about an
 *  eighth of the circle, so that the middle still has a stretch at full tone. */
const LAP_FADE = 0.13
/** SVG has no conic gradient, so a lap is cut into short arcs. Ten is where the
 *  steps stop showing at this size, and only a ring that lapped pays for them. */
const LAP_FADE_STEPS = 10

/** A colour with a trace of the lap hue: enough to see that the ring came round again. */
function warmed(kind: ProjectKindBlock, isDark: boolean, amount: number): number[] {
  const channels = projectKindChannelsBlock(kind, isDark).split(',').map(Number)
  return towardsBlock(channels, HEATMAP_SCALE_BLOCK[isDark ? 'dark' : 'light'].lap, amount)
}

/** The disc: thinking against the pool. A day of pure building leaves it empty, which is the state worth spotting. */
function discFill(mix: WorkMixCellBlock, isDark: boolean): string {
  // The ramp starts low, since the disc fills most of the day and a thin day
  // would read as a heavy one, and ends low, so the day number keeps one ink on
  // every disc.
  const { disc } = HEATMAP_SCALE_BLOCK[isDark ? 'dark' : 'light']
  const alpha = disc.from + mix.fill * disc.span
  // Past one pool that ramp is spent, so more pools warm the disc, as laps do a ring.
  const extra = Math.min(WORK_MIX_MAX_LAPS_BLOCK - 1, Math.max(0, mix.fillRawRatio - 1))
  return `rgba(${warmed('thinking', isDark, (extra / (WORK_MIX_MAX_LAPS_BLOCK - 1)) * 0.28).join(',')},${alpha.toFixed(3)})`
}

interface Arc { key: string; start: number; len: number; css: string; cap: 'round' | 'butt' }

/**
 * A ring as arcs, in shares of the circle. A closed ring cannot say more, so
 * each further pool goes round again from 12 o'clock, stronger and a little
 * warmer, over the lap below. Not darker: near-black laps told 5h from 12h by
 * destroying the colour that says the kind.
 */
function ringArcs(kind: RingKind, segment: WorkMixSegmentBlock, isDark: boolean): Arc[] {
  const arcs: Arc[] = []
  for (let lap = 0; lap < WORK_MIX_MAX_LAPS_BLOCK; lap++) {
    const portion = segment.raw - lap
    if (portion <= 0) break
    const colour = warmed(kind, isDark, [0, 0.22, 0.45][lap])
    if (lap === 0) {
      arcs.push({ key: `${kind}-0`, start: 0, len: segment.sweep, css: rgba(colour, 0.6), cap: 'round' })
      continue
    }
    // Both ends fade, since a butted edge reads as a fault in the drawing. They
    // fade to clear in the lower lap's hue: the lap is painted over that one,
    // and its colour laid on twice would leave the seam this removes.
    const alpha = lap === 1 ? 0.9 : 1
    const below = warmed(kind, isDark, [0, 0.22, 0.45][lap - 1])
    const len = Math.min(1, portion)
    const fade = Math.min(LAP_FADE, len / 2) // a short lap fades over its own length
    const stepLen = len / LAP_FADE_STEPS
    for (let i = 0; i < LAP_FADE_STEPS; i++) {
      const start = i * stepLen
      const mid = start + stepLen / 2
      const t = Math.min(1, Math.min(mid, len - mid) / fade)
      arcs.push({
        key: `${kind}-${lap}-${i}`,
        start,
        len: stepLen + 0.004, // over the next by a hair, so the steps leave no seams
        css: rgba(below.map((from, c) => from + (colour[c] - from) * t), alpha * t),
        cap: 'butt', // a round cap would bulge at every join
      })
    }
  }
  return arcs
}

const rgba = (rgb: number[], alpha: number) => `rgba(${rgb.map(Math.round).join(',')},${alpha.toFixed(3)})`

/**
 * One day's rings, laid over its cell. Only marks that say something are drawn:
 * a grey track for every empty ring became, over a year of days, the loudest
 * thing on the screen. `restHatchId`: on a rest day, the hatch to lay over the
 * disc (RestHatchBlock).
 */
export function WorkMixRingsBlock({ mix, sizePx, isDark, restHatchId }: {
  mix: WorkMixCellBlock
  sizePx: number
  isDark: boolean
  restHatchId: string | null
}) {
  const c = sizePx / 2
  const discRadius = Math.max(2, c - RING_KINDS.length * STROKE_PX)
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0"
      width={sizePx}
      height={sizePx}
      viewBox={`0 0 ${sizePx} ${sizePx}`}
    >
      {/* A small dot for a day with no thinking, so an empty day is still a day and not a hole in the grid. */}
      {mix.fill <= 0 ? (
        <circle cx={c} cy={c} r={1.5} fill={chartPartsBlock(isDark).nothing} />
      ) : (
        <circle cx={c} cy={c} r={discRadius} fill={discFill(mix, isDark)} />
      )}
      {/* Held to the disc: over the whole cell it ran out past the rings as a ragged halo. */}
      {restHatchId && <circle cx={c} cy={c} r={discRadius} fill={`url(#${restHatchId})`} />}
      {RING_KINDS.flatMap((kind, index) => {
        const segment = mix.segments.find(s => s.kind === kind)
        const radius = c - STROKE_PX / 2 - index * STROKE_PX
        if (!segment || radius <= STROKE_PX) return []
        const circumference = 2 * Math.PI * radius
        return ringArcs(kind, segment, isDark).map(({ key, start, len, css, cap }) => (
          <circle
            key={key}
            cx={c}
            cy={c}
            r={radius}
            fill="none"
            stroke={css}
            strokeWidth={STROKE_PX}
            strokeLinecap={cap}
            strokeDasharray={`${circumference * len} ${circumference}`}
            strokeDashoffset={-circumference * start}
            // From 12 o'clock and clockwise, like every progress ring.
            transform={`rotate(-90 ${c} ${c})`}
          />
        ))
      })}
    </svg>
  )
}

/** The rest-day hatch, defined once for every day that wears it. */
export function RestHatchBlock({ id, isDark }: { id: string; isDark: boolean }) {
  return (
    <svg aria-hidden width={0} height={0} className="absolute">
      <defs>
        <pattern
          id={id}
          width={4}
          height={4}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          {/* Faint: a stronger stripe made the rest day the heaviest mark in the row, ahead of the selected one. */}
          <rect width={1} height={4} fill={chartPartsBlock(isDark).stripe} />
        </pattern>
      </defs>
    </svg>
  )
}

const GLYPH_PX = 12
/** Not to scale: flush hairlines would be one grey smudge at this size. */
const GLYPH_RADII: Record<RingKind, number> = { building: 5.25, other: 3.5, maintenance: 1.75 }

/** The rings in small with one kind lit, before that kind's hours: the legend this view otherwise lacks. Null for a kind that draws no mark. */
export function WorkMixGlyphBlock({ kind, isDark }: { kind: ProjectKindBlock; isDark: boolean }) {
  if (!(kind in GLYPH_RADII) && kind !== 'thinking') return null
  const c = GLYPH_PX / 2
  const colour = `rgb(${projectKindChannelsBlock(kind, isDark)})`
  return (
    <svg
      aria-hidden
      className="mr-1.5 inline-block shrink-0 self-center text-foreground"
      width={GLYPH_PX}
      height={GLYPH_PX}
      viewBox={`0 0 ${GLYPH_PX} ${GLYPH_PX}`}
    >
      {RING_KINDS.map(ring => (
        <circle
          key={ring}
          cx={c}
          cy={c}
          r={GLYPH_RADII[ring]}
          fill="none"
          stroke={ring === kind ? colour : 'currentColor'}
          strokeWidth={ring === kind ? 1.5 : 1}
          opacity={ring === kind ? 1 : 0.14}
        />
      ))}
      {kind === 'thinking' && <circle cx={c} cy={c} r={2.75} fill={colour} />}
    </svg>
  )
}
