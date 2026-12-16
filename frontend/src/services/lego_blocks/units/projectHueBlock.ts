/**
 * projectHueBlock — one hue per project, and the colours made from it.
 *
 * Colours are built in OKLCH, where equal lightness looks equally light to the
 * eye (HSL does not: an HSL violet reads far deeper than an HSL yellow at the
 * same "lightness", which is what made some project colours look neon). Every
 * project colour has the same lightness and a capped chroma; only the hue
 * differs. A colour the person picked keeps its hue and is softened the same
 * way.
 *
 * Hues come from the project's name. Picked hues are claimed first; then each
 * other project, in key order, takes its name's hue unless that is too close to
 * one already taken, in which case it moves the smallest distance that is far
 * enough. The whole project list is resolved together, so nothing depends on
 * which projects happen to be busy in a date range.
 */

type Rgb = [number, number, number]

/** Pastel used for folder icons and other soft swatches. */
const PASTEL_LIGHT = { l: 0.83, c: 0.085 }
const PASTEL_DARK = { l: 0.8, c: 0.08 }
/** Deeper tone of the same hue, for chart lines on the cream background. */
const CHART_LIGHT = { l: 0.7, c: 0.12 }

/** Hue gaps tried, widest first, before a project settles on its own hue. */
const SEPARATION_STEPS = [30, 22, 15, 10]

function srgbToLinear(c: number): number {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function linearToSrgb(v: number): number {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
  return c * 255
}

function rgbToOklch([r, g, b]: Rgb): { l: number; c: number; h: number } {
  const lr = srgbToLinear(r)
  const lg = srgbToLinear(g)
  const lb = srgbToLinear(b)
  const l = Math.cbrt(0.4122214708 * lr + 0.5363288310 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  const h = (Math.atan2(B, A) * 180) / Math.PI
  return { l: L, c: Math.hypot(A, B), h: (h + 360) % 360 }
}

function oklchToLinear(l: number, c: number, h: number): Rgb {
  const rad = (h * Math.PI) / 180
  const A = c * Math.cos(rad)
  const B = c * Math.sin(rad)
  const l_ = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m_ = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s_ = (l - 0.0894841775 * A - 1.2914855480 * B) ** 3
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.7076147010 * s_,
  ]
}

/** OKLCH → sRGB 0..255, lowering chroma until the colour fits the screen. */
export function oklchToRgbBlock(l: number, c: number, h: number): Rgb {
  let chroma = c
  for (let i = 0; i < 40; i += 1) {
    const lin = oklchToLinear(l, chroma, h)
    if (lin.every(v => v >= -0.0005 && v <= 1.0005)) {
      return lin.map(v => Math.round(Math.min(255, Math.max(0, linearToSrgb(v))))) as Rgb
    }
    chroma *= 0.92
  }
  const grey = Math.round(linearToSrgb(l ** 3))
  return [grey, grey, grey]
}

export function hexToRgbBlock(hex: string): Rgb | null {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex.trim())) return null
  const v = hex.trim()
  return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]
}

function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`
}

/** A project's hue, plus how saturated it may be (a greyish pick stays grey). */
export interface ProjectHueBlock {
  hue: number
  /** 0..1 share of the full pastel chroma. 1 for automatic colours. */
  strength: number
}

/** Hue and strength of a picked colour, or null if it is not `#rrggbb`. */
export function hueOfPickedColorBlock(hex: string): ProjectHueBlock | null {
  const rgb = hexToRgbBlock(hex)
  if (!rgb) return null
  const { c, h } = rgbToOklch(rgb)
  // Anything with real colour gets the full pastel strength; a near-grey pick
  // keeps its quietness instead of being dyed.
  return { hue: h, strength: Math.min(1, c / 0.06) }
}

/** Stable hue (0..360) preferred by a name, before any collision moves it. */
export function nameHueBlock(name: string): number {
  let hash = 2166136261
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return ((hash >>> 0) % 3600) / 10
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/** The hue nearest `preferred` that is at least `gap` from every taken hue. */
function nearestFreeHue(preferred: number, taken: readonly number[], gap: number): number | null {
  for (let step = 0; step <= 180; step += 1) {
    for (const candidate of step === 0 ? [preferred] : [preferred + step, preferred - step]) {
      const hue = (candidate + 360) % 360
      if (taken.every(t => hueDistance(t, hue) >= gap)) return hue
    }
  }
  return null
}

/** Where a name lands given the hues already taken: its own hue if far enough
 *  from them, else the nearest hue that is, trying wide gaps before narrow. */
export function settleHueBlock(name: string, taken: readonly number[]): number {
  const preferred = nameHueBlock(name)
  for (const gap of SEPARATION_STEPS) {
    const hue = nearestFreeHue(preferred, taken, gap)
    if (hue != null) return hue
  }
  return preferred
}

/**
 * Resolve every project's hue at once. Picked colours claim their hues first;
 * the rest settle in key order, so the result depends only on the project list
 * and the picks.
 */
export function assignProjectHuesBlock(
  keys: readonly string[],
  pickedByKey: Readonly<Record<string, string>>,
): Map<string, ProjectHueBlock> {
  const out = new Map<string, ProjectHueBlock>()
  const taken: number[] = []
  for (const key of keys) {
    const picked = pickedByKey[key] ? hueOfPickedColorBlock(pickedByKey[key]) : null
    if (!picked) continue
    out.set(key, picked)
    if (picked.strength > 0.5) taken.push(picked.hue)
  }
  for (const key of [...keys].sort()) {
    if (out.has(key)) continue
    const hue = settleHueBlock(key, taken)
    out.set(key, { hue, strength: 1 })
    taken.push(hue)
  }
  return out
}

/** The pastel of a hue: folder icons and soft swatches. */
export function pastelColorBlock(hue: ProjectHueBlock, isDark: boolean): string {
  const tone = isDark ? PASTEL_DARK : PASTEL_LIGHT
  return rgbToHex(oklchToRgbBlock(tone.l, tone.c * hue.strength, hue.hue))
}

/** The deeper chart tone of the same hue, as sRGB. */
export function chartRgbBlock(hue: ProjectHueBlock): Rgb {
  return oklchToRgbBlock(CHART_LIGHT.l, CHART_LIGHT.c * hue.strength, hue.hue)
}
