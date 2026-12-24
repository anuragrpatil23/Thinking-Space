// The soft glow under each large neighbourhood of the vault graph, and where each one is in this frame.
// The names over them are vaultGraphLabelsBlock's.

import { REGION_MAX_COUNT, REGION_MIN_MEMBERS, type ClusterRegionDef, type ClusterRegionFrame } from '@/components/lego_blocks/units/vaultGraphRegionsBlock'
import { nodeShownBlock, type VaultGraphViewBlock } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import { GRAPH_NODE_BLOCK, colourChannelsBlock, rgbaBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { nodeRadiusBlock } from '@/services/lego_blocks/units/vaultGraphForcesBlock'

/** Where a neighbourhood is, from its members that show; null when none does. */
function regionFrameBlock(view: VaultGraphViewBlock, region: ClusterRegionDef): ClusterRegionFrame | null {
  let sx = 0
  let sy = 0
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity]
  let n = 0
  for (const m of region.members) {
    if (!nodeShownBlock(view, m)) continue
    sx += m.x ?? 0
    sy += m.y ?? 0
    const reach = nodeRadiusBlock(m)
    left = Math.min(left, (m.x ?? 0) - reach)
    right = Math.max(right, (m.x ?? 0) + reach)
    top = Math.min(top, (m.y ?? 0) - reach)
    bottom = Math.max(bottom, (m.y ?? 0) + reach)
    n += 1
  }
  if (n === 0) return null
  const cx = sx / n
  const cy = sy / n
  let sd = 0
  for (const m of region.members) {
    if (!nodeShownBlock(view, m)) continue
    const dx = (m.x ?? 0) - cx
    const dy = (m.y ?? 0) - cy
    sd += dx * dx + dy * dy
  }
  const r = Math.max(26, Math.sqrt(sd / n) * 1.8 + 14)
  return { key: region.key, cx, cy, r, left: Math.max(left, cx - r), right: Math.min(right, cx + r), top: Math.max(top, cy - r), bottom: Math.min(bottom, cy + r), count: n, label: region.label, project: region.project }
}

function fillGlow(ctx: CanvasRenderingContext2D, { cx, cy, r }: ClusterRegionFrame, fill: CanvasGradient): void {
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, 2 * Math.PI)
  ctx.fillStyle = fill
  ctx.fill()
}

/**
 * Draws the glows, under the notes, and gives back where each region is. Worked out anew each frame
 * from the members that show; membership itself is fixed, so this is one pass over the clustered notes.
 */
export function drawGlowsBlock(view: VaultGraphViewBlock, regions: readonly ClusterRegionDef[], ctx: CanvasRenderingContext2D): ClusterRegionFrame[] {
  const frames: ClusterRegionFrame[] = []
  // Regions are ambient chrome: recede under hover focus and lenses.
  const fade = (1 - view.dimEase * 0.75) * (view.emphasis.mode === 'none' ? 1 : 0.4)
  if (fade < 0.05) return frames
  for (const [at, region] of regions.entries()) {
    const frame = regionFrameBlock(view, region)
    if (!frame) continue
    frames.push(frame)
    // Named, but no glow; nor when scrubbed or filtered down to nearly nothing.
    if (at >= REGION_MAX_COUNT || region.members.length < REGION_MIN_MEMBERS || frame.count < 4) continue
    const { cx, cy, r } = frame
    const glowRgb = colourChannelsBlock(view.colors.get(region.project) ?? GRAPH_NODE_BLOCK)
    const base = (view.isDark ? 0.09 : 0.07) * fade
    const glow = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r)
    glow.addColorStop(0, rgbaBlock(glowRgb, base))
    glow.addColorStop(0.65, rgbaBlock(glowRgb, base * 0.55))
    glow.addColorStop(1, rgbaBlock(glowRgb, 0))
    fillGlow(ctx, frame, glow)
    // Faint top-left sheen — the soft-3D read without any real chrome.
    const hx = cx - r * 0.3
    const hy = cy - r * 0.35
    const sheen = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 0.75)
    sheen.addColorStop(0, `rgba(255,255,255,${((view.isDark ? 0.045 : 0.14) * fade).toFixed(3)})`)
    sheen.addColorStop(1, 'rgba(255,255,255,0)')
    fillGlow(ctx, frame, sheen)
  }
  return frames
}
