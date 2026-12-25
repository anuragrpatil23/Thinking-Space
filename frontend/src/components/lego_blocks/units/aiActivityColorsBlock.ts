// Per-project color palette for Claude activity charts.
// Same color for the same project everywhere (chips, heatmap tint, stacked
// area, sparkline) so the eye learns the mapping over time.
//
// One project, one colour, on every page and every day. The colour comes from the project's
// name alone, or, when two projects in Settings ▸ Projects want the same one, from which was
// added first. How busy a project is and which others are on the page never count.
//
// Resolution order in getProjectColor: the colour a person picked (Settings ▸ Projects) >
// noise/unknown buckets > a defined project's own slot > the slot of the name's hash.
// Defined projects never share a colour (up to 60); a folder that is no project may share one.

import { resolveProjectColorOverrideBlock } from '@/services/lego_blocks/units/aiActivityMappingBlock'
import { readCachedProjectKeysBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { chartPartsBlock, CHART_NOISE_BLOCK, CHART_SERIES_BLOCK, CHART_UNKNOWN_BLOCK } from '@/services/lego_blocks/units/chartPaletteBlock'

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
function paletteEntry(r: number, g: number, b: number, isDark: boolean): ProjectColorEntry {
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

// Total distinct colors available. Generated slots extend the curated set using
// golden-angle hue stepping (maximizes separation between successive slots) with
// a small lightness cycle so nearby hues still read apart.
const PALETTE_SIZE = 60

function buildPalette(isDark: boolean): ReadonlyArray<ProjectColorEntry> {
  const out: ProjectColorEntry[] = CHART_SERIES_BLOCK.map(([r, g, b]) => paletteEntry(r, g, b, isDark))
  const GOLDEN_ANGLE = 137.508
  // Offset the generated hues off the curated ones so they don't near-duplicate.
  let hue = 24
  for (let i = out.length; i < PALETTE_SIZE; i += 1) {
    hue = (hue + GOLDEN_ANGLE) % 360
    const lightness = 0.6 + (i % 3) * 0.06 // 0.60 / 0.66 / 0.72
    const [r, g, b] = hslToRgb(hue / 360, 0.68, lightness)
    out.push(paletteEntry(r, g, b, isDark))
  }
  return out
}

const PALETTE: ReadonlyArray<ProjectColorEntry> = buildPalette(false)
const DARK_PALETTE: ReadonlyArray<ProjectColorEntry> = buildPalette(true)

// Warm clay/terracotta — distinct from the grey empty-cell background so an
// unknown-project day actually shows up on the heatmap (previously it blended
// in with empty cells because both were grey).
const UNKNOWN_ENTRY: ProjectColorEntry = paletteEntry(...CHART_UNKNOWN_BLOCK, false)
const UNKNOWN_ENTRY_DARK: ProjectColorEntry = paletteEntry(...CHART_UNKNOWN_BLOCK, true)

// Dusty mauve — visible against the grey empty-cell background while still
// reading as a "noise / background activity" bucket (auto-commits, telegram
// pings, etc.). Previously a stone-grey that blended into empty cells.
const NOISE_ENTRY: ProjectColorEntry = paletteEntry(...CHART_NOISE_BLOCK, false)
const NOISE_ENTRY_DARK: ProjectColorEntry = paletteEntry(...CHART_NOISE_BLOCK, true)

/** Parse `#rrggbb` into [r,g,b]; returns null if not a 6-digit hex. */
function hexToRgb(hex: string): [number, number, number] | null {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return null
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ]
}

/** Build a full ProjectColorEntry from a single hex, matching the opacity
 *  ramps used by the hand-picked palette so user colors read identically. */
function entryFromHex(hex: string, isDark: boolean): ProjectColorEntry | null {
  const rgb = hexToRgb(hex)
  if (!rgb) return null
  return paletteEntry(rgb[0], rgb[1], rgb[2], isDark)
}

function isBucketName(name: string): boolean {
  return (name.startsWith('[') && name.endsWith(']')) || name === '<unknown>'
}

/** Stable palette slot preferred by a project name (before collision probing). */
function hashSlot(name: string): number {
  let hash = 0
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0
  return Math.abs(hash) % PALETTE.length
}

/** First unused slot at or after `preferred`, wrapping around. Falls back to
 *  `preferred` only when all 60 slots are taken (>60 projects). */
function firstFreeSlot(preferred: number, used: Set<number>): number {
  for (let i = 0; i < PALETTE.length; i += 1) {
    const slot = (preferred + i) % PALETTE.length
    if (!used.has(slot)) return slot
  }
  return preferred
}

let dealtFor: readonly string[] | null = null
let slotByKey = new Map<string, number>()

/** The slots of the defined projects, dealt in the order they were added, so a new one moves no
 *  other's. A project with a picked colour keeps its slot too: picking one moves nobody either. */
function definedSlots(): Map<string, number> {
  const keys = readCachedProjectKeysBlock()
  if (keys === dealtFor) return slotByKey
  const used = new Set<number>()
  slotByKey = new Map()
  for (const key of keys) {
    if (isBucketName(key) || slotByKey.has(key)) continue
    const slot = firstFreeSlot(hashSlot(key), used)
    slotByKey.set(key, slot)
    used.add(slot)
  }
  dealtFor = keys
  return slotByKey
}

export function getProjectColor(name: string, isDark = false): ProjectColorEntry {
  // User override wins over everything (including noise/unknown buckets).
  const override = resolveProjectColorOverrideBlock(name)
  if (override) {
    const entry = entryFromHex(override, isDark)
    if (entry) return entry
  }
  if (name.startsWith('[') && name.endsWith(']')) return isDark ? NOISE_ENTRY_DARK : NOISE_ENTRY
  if (name === '<unknown>') return isDark ? UNKNOWN_ENTRY_DARK : UNKNOWN_ENTRY
  const palette = isDark ? DARK_PALETTE : PALETTE
  return palette[definedSlots().get(name) ?? hashSlot(name)]
}

/** A project's fill for a chart that knows itself whether it is day or night, and its strong colour for a mark in words. */
export const projectSurfaceBlock = (name: string): { light: string; dark: string } => ({ light: getProjectColor(name).fill, dark: getProjectColor(name, true).fill })
/** What no project is named for, or all the small ones together. */
export const REST_SURFACE_BLOCK = { light: chartPartsBlock(false).rest, dark: chartPartsBlock(true).rest }

/** The charts keep every project's colour; the legend under each lists only
 *  the range's biggest few, then "+N more". Hover cards show everything. */
export const LEGEND_TOP_PROJECTS = 4

/** Left and right gutter of every AI Activity chart, in px. Trend's date labels
 *  and day totals live in it (48px column + 12px gap), and Plan usage's % axis
 *  and empty right margin take the same width, so the plots — and their
 *  legends — start and end on the same lines down the card. */
export const CHART_GUTTER_PX = 60
/** The same margin at the right of the charts that have no totals there. */
export const CHART_ROOM_CLASS_BLOCK = 'pr-[60px] max-sm:pr-3'
