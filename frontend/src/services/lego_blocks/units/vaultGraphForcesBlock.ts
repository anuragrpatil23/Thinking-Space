// The vault graph's folder-gravity forces, moved out of VaultGraphCanvasBlock.tsx unchanged.
import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

// ── Folder-gravity clustering ──
// Wikilinks alone converge on a hairball: the force layout has no idea what
// matters. But the human already classified the vault by filing things — so
// every note is pulled toward the centroid of its folder (strong) and of its
// project (gentle). Structure emerges as neighborhoods; wikilinks stay the
// weak long-range threads crossing between them. Runs only during the initial
// settle — positions freeze afterwards like every other force here.

/** Simulation-time node: d3-force adds velocity fields it integrates each tick. */
type SimNode = VaultGraphNode & { vx: number; vy: number }

/** The neighborhood a note belongs to: its project's top-level folder — one
 *  level shallower than the deepest folder, so `thinking-organizer/{epics,
 *  thoughts}` reads as one "thinking-organizer" region instead of splintering.
 *  The key keeps the full project prefix, so every project's templated
 *  "AI Synthesis" folder stays a distinct cluster (they never fuse by name);
 *  `folder` is that top-level folder, '' when the note sits in the project root.
 *
 *  The prefix comes off the node. This file used to carry its own copy of the
 *  container-root rule "so the grouping math doesn't couple the canvas to the
 *  data block" — but two copies of a rule are coupling with no one responsible
 *  for keeping them equal, and the copy here was hardcoded to three folder
 *  names that only exist in one vault. */
export function regionGroupOf(node: Pick<VaultGraphNode, 'id' | 'projectPrefix'>): { key: string; folder: string } {
  const prefix = node.projectPrefix
  const rest = node.id.startsWith(`${prefix}/`) ? node.id.slice(prefix.length + 1) : ''
  const segs = rest.split('/')
  // note directly under the project root — no sub-folder to name
  if (segs.length <= 1) return { key: prefix, folder: '' }
  return { key: `${prefix}/${segs[0]}`, folder: segs[0] }
}

export function regionKeyOf(node: Pick<VaultGraphNode, 'id' | 'projectPrefix'>): string {
  return regionGroupOf(node).key
}

/** d3 custom force: nudge each node toward its group's centroid. Groups with a
 *  single member get no pull (their centroid is themselves). */
export function makeCentroidForce(keyOf: (node: VaultGraphNode) => string, strength: number) {
  let nodes: SimNode[] = []
  const force = (alpha: number) => {
    const groups = new Map<string, { x: number; y: number; count: number }>()
    for (const node of nodes) {
      const key = keyOf(node)
      let group = groups.get(key)
      if (!group) groups.set(key, (group = { x: 0, y: 0, count: 0 }))
      group.x += node.x ?? 0
      group.y += node.y ?? 0
      group.count += 1
    }
    const k = strength * alpha
    for (const node of nodes) {
      const group = groups.get(keyOf(node))
      if (!group || group.count < 2) continue
      node.vx += (group.x / group.count - (node.x ?? 0)) * k
      node.vy += (group.y / group.count - (node.y ?? 0)) * k
    }
  }
  // The simulation hands in VaultGraphNode[]; d3-force has already attached
  // vx/vy to each node by the time the force body runs.
  force.initialize = (initNodes: VaultGraphNode[]) => {
    nodes = initNodes as SimNode[]
  }
  return force
}

export const FOLDER_CLUSTER_STRENGTH = 0.22
export const PROJECT_CLUSTER_STRENGTH = 0.04
