// Whether what moves now moves slowly: then half the pictures show the same (useSteppedMotionBlock).

/** Pixels or degrees a second. A bob of 7 px in 1.6 s is slow, a hop of 18 px in 0.7 s is not. */
const SLOW_UP_TO = 8
/** A fade from nothing to all counts as a way of so many pixels. */
const FADE_PX = 20

type Part = { from: number; to: number; way: number }
const partsOf = new WeakMap<AnimationEffect, Part[]>()

/** The way between two keyframes; endless for a movement this cannot read (a scale, a background). */
function wayBetween(a: ComputedKeyframe, b: ComputedKeyframe): number {
  const read = (transform: unknown) => {
    if (transform === undefined || transform === 'none') return 0
    const simple = /^(?:translate|rotate|skew)[XY]?\((-?[\d.]+)(?:px|deg)?\)$/.exec(String(transform))
    return simple ? Number(simple[1]) : null
  }
  const [from, to] = [read(a.transform), read(b.transform)]
  if (a.transform !== b.transform && (from === null || to === null)) return Infinity
  const fade = a.opacity === undefined || b.opacity === undefined ? 0 : Math.abs(Number(b.opacity) - Number(a.opacity)) * FADE_PX
  return Math.max(Math.abs((to ?? 0) - (from ?? 0)), fade)
}

function partsBlock(effect: KeyframeEffect): Part[] {
  const known = partsOf.get(effect)
  if (known) return known
  const frames = effect.getKeyframes()
  const parts = frames.slice(1).map((frame, i) => ({ from: frames[i].computedOffset, to: frame.computedOffset, way: wayBetween(frames[i], frame) }))
  partsOf.set(effect, parts)
  return parts
}

export function isSlowMotionBlock(animations: readonly Animation[]): boolean {
  return animations.every(({ effect }) => {
    if (!effect || !('getKeyframes' in effect)) return false
    const { progress, duration } = effect.getComputedTiming()
    if (progress === null || progress === undefined) return true // not begun: nothing moves
    const part = partsBlock(effect as KeyframeEffect).find(({ from, to }) => progress >= from && progress <= to)
    return part !== undefined && part.way / ((part.to - part.from) * Number(duration) / 1000) <= SLOW_UP_TO
  })
}
