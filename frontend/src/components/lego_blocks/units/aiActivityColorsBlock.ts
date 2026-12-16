// Per-project colours for AI activity charts and the explorer's project folders.
// Same colour for the same project everywhere (chips, heatmap tint, stacked
// area, sparkline, folder icon) so the eye learns the mapping over time.
//
// Hues come from projectHueBlock: a colour picked for the project keeps its hue,
// every other project takes its name's hue unless that sits too close to one
// already taken, and the whole project list is resolved together, so a colour
// never changes with the date range or with which projects are busy. Every
// colour has the same perceived lightness and a capped strength, so none is
// neon: folders get the pastel, charts a deeper tone of the same hue.
//
// Resolution order in getProjectColor: picked colour (this device's mapping
// page, then the project) > noise/unknown buckets > settled name hue.

import { resolveProjectColorOverrideBlock } from '@/services/lego_blocks/units/aiActivityMappingBlock'
import {
  readCachedProjectColorsBlock,
  readCachedProjectKeysBlock,
} from '@/services/lego_blocks/units/projectRegistryBlock'
import {
  assignProjectHuesBlock,
  chartRgbBlock,
  pastelColorBlock,
  settleHueBlock,
  type ProjectHueBlock,
} from '@/services/lego_blocks/units/projectHueBlock'


export interface ProjectColorEntry {
  /** Primary stroke / chip text color. */
  stroke: string
  /** Filled area tint. */
  fill: string
  /** Soft chip background (for active chip). */
  chipBg: string
  /** Subtle muted dot (legend / inactive chip border). */
  dot: string
  /** Text color for labels rendered ON TOP of `fill`. In dark mode `fill` is a
   *  light pastel, so on-fill text must be dark to stay legible; the vivid
   *  `stroke` (also light) would vanish against it. */
  fillText: string
  /** Soft pastel of the same hue: folder icons and other quiet swatches. */
  pastel: string
}

// In light mode the fill is a 45% alpha layer over cream — the compositor
// mixes in the light background and the eye sees an opaque pastel. Over a
// near-black background ANY meaningful alpha mixes black in and turns the
// color muddy, no matter how the base is pre-tuned. So dark mode doesn't use
// alpha for fills at all: it emits an (effectively) opaque pastel-toned color
// — desaturated and lightened in HSL — which is the same end state light mode
// reaches via compositing. Two dark variants:
//  - vivid (stroke/dot): lightness floor only, for legible small text/dots.
//  - pastel (fill, near-opaque; chipBg keeps a soft alpha): s×0.7, l≥0.70.
function paletteEntry(r: number, g: number, b: number, isDark: boolean, pastel = `rgb(${r},${g},${b})`): ProjectColorEntry {
  if (isDark) {
    const [h, s, l] = rgbToHsl(r, g, b)
    const [vr, vg, vb] = hslToRgb(h, s, Math.max(l, 0.66))
    const [dr, dg, db] = hslToRgb(h, s * 0.7, Math.max(l, 0.7))
    // On-fill text: deep same-hue tone that reads against the light pastel fill.
    const [tr, tg, tb] = hslToRgb(h, Math.min(1, s * 1.1), 0.16)
    return {
      stroke: `rgb(${vr},${vg},${vb})`,
      fill: `rgba(${dr},${dg},${db},0.95)`,
      chipBg: `rgba(${dr},${dg},${db},0.22)`,
      dot: `rgba(${vr},${vg},${vb},0.7)`,
      fillText: `rgb(${tr},${tg},${tb})`,
      pastel,
    }
  }
  return {
    stroke: `rgb(${r},${g},${b})`,
    fill: `rgba(${r},${g},${b},0.45)`,
    chipBg: `rgba(${r},${g},${b},0.15)`,
    dot: `rgba(${r},${g},${b},0.6)`,
    // Light mode fill is a pale tint over cream, so the saturated stroke reads
    // fine on top of it.
    fillText: `rgb(${r},${g},${b})`,
    pastel,
  }
}

/** RGB 0..255 → HSL (all channels 0..1). Inverse of hslToRgb below. */
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  return [h / 6, s, l]
}

/** HSL (all channels 0..1) → [r,g,b] 0..255. Used to synthesize the extended
 *  palette beyond the hand-picked leading colors. */
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255)
    return [v, v, v]
  }
  const hue2rgb = (p: number, q: number, t: number): number => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ]
}

// Warm clay/terracotta — distinct from the grey empty-cell background so an
// unknown-project day actually shows up on the heatmap (previously it blended
// in with empty cells because both were grey).
const UNKNOWN_ENTRY: ProjectColorEntry = paletteEntry(217, 119, 87, false)
const UNKNOWN_ENTRY_DARK: ProjectColorEntry = paletteEntry(217, 119, 87, true)

// Dusty mauve — visible against the grey empty-cell background while still
// reading as a "noise / background activity" bucket (auto-commits, telegram
// pings, etc.). Previously a stone-grey that blended into empty cells.
const NOISE_ENTRY: ProjectColorEntry = paletteEntry(190, 130, 160, false)
const NOISE_ENTRY_DARK: ProjectColorEntry = paletteEntry(190, 130, 160, true)

// Every project's hue, resolved together. Recomputed only when the project list
// or a picked colour changes; the signature is cheap next to a chart render.
let hueSignature = ''
let huesByKey = new Map<string, ProjectHueBlock>()

function projectHues(): Map<string, ProjectHueBlock> {
  const keys = readCachedProjectKeysBlock()
  const picked: Record<string, string> = {}
  for (const key of keys) {
    const hex = resolveProjectColorOverrideBlock(key)
    if (hex) picked[key] = hex
  }
  const signature = JSON.stringify([keys, picked])
  if (signature !== hueSignature) {
    hueSignature = signature
    huesByKey = assignProjectHuesBlock(keys, picked)
  }
  return huesByKey
}

/** A name outside the project list (a raw detected name) settles against the
 *  list's hues without taking one of its own. */
function hueFor(name: string): ProjectHueBlock {
  const hues = projectHues()
  const known = hues.get(name)
  if (known) return known
  const override = resolveProjectColorOverrideBlock(name) ?? readCachedProjectColorsBlock()[name]
  if (override) {
    const fromPick = assignProjectHuesBlock([name], { [name]: override }).get(name)
    if (fromPick) return fromPick
  }
  return { hue: settleHueBlock(name, [...hues.values()].map(h => h.hue)), strength: 1 }
}

/** Every colour for one hue: the chart tone and its fills, plus the pastel. */
export function projectColorFromHueBlock(hue: ProjectHueBlock, isDark: boolean): ProjectColorEntry {
  const [r, g, b] = chartRgbBlock(hue)
  return paletteEntry(r, g, b, isDark, pastelColorBlock(hue, isDark))
}

export function getProjectColor(name: string, isDark = false): ProjectColorEntry {
  // A bucket keeps its fixed colour unless the person picked one for it.
  const bucket = (name.startsWith('[') && name.endsWith(']')) || name === '<unknown>'
  if (bucket && !resolveProjectColorOverrideBlock(name)) {
    if (name === '<unknown>') return isDark ? UNKNOWN_ENTRY_DARK : UNKNOWN_ENTRY
    return isDark ? NOISE_ENTRY_DARK : NOISE_ENTRY
  }
  return projectColorFromHueBlock(hueFor(name), isDark)
}

/** The charts keep every project's colour; the legend under each lists only
 *  the range's biggest few, then "+N more". Hover cards show everything. */
export const LEGEND_TOP_PROJECTS = 4

/** Left and right gutter of every AI Activity chart, in px. Trend's date labels
 *  and day totals live in it (48px column + 12px gap), and Plan usage's % axis
 *  and empty right margin take the same width, so the plots — and their
 *  legends — start and end on the same lines down the card. */
export const CHART_GUTTER_PX = 60

