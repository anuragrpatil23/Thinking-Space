// How the vault graph is laid out: its forces, and the settling itself. No page and no canvas here:
// it runs in a worker (vaultGraphLayoutWorkerBlock.ts).
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation } from 'd3-force-3d'
import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

// ── Folder-gravity clustering ──
// Wikilinks alone converge on a hairball: the force layout has no idea what
// matters. But the human already classified the vault by filing things — so
// every note is pulled toward the centroid of its folder (strong) and of its
// project (gentle). Structure emerges as neighborhoods; wikilinks stay the
// weak long-range threads crossing between them. Runs only during the initial
// settle — positions freeze afterwards like every other force here.

/** Simulation-time node: d3-force adds velocity fields it integrates each tick. */
type SimNode = VaultGraphLayoutNode & { vx: number; vy: number }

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
export function makeCentroidForce(keyOf: (node: VaultGraphLayoutNode) => string, strength: number) {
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
  // The simulation hands in VaultGraphLayoutNode[]; d3-force has already attached
  // vx/vy to each node by the time the force body runs.
  force.initialize = (initNodes: VaultGraphLayoutNode[]) => {
    nodes = initNodes as SimNode[]
  }
  return force
}

export const FOLDER_CLUSTER_STRENGTH = 0.22
export const PROJECT_CLUSTER_STRENGTH = 0.04

export function nodeRadiusBlock(node: Pick<VaultGraphNode, 'degree'>): number {
  return Math.min(10, 1.8 + Math.sqrt(node.degree) * 0.75)
}

/** What the layout needs of a note. One with `fx` and `fy` stays where it is. */
export type VaultGraphLayoutNode = Pick<VaultGraphNode, 'id' | 'project' | 'projectPrefix' | 'degree' | 'fx' | 'fy'> & { x?: number; y?: number }
export interface VaultGraphLayoutAsk { nodes: VaultGraphLayoutNode[]; links: { source: string; target: string }[] }

/** Rounds before the first picture, and in all: what force-graph ran as warm-up and cool-down. */
export const LAYOUT_FIRST_PICTURE_TICKS = 80
export const LAYOUT_TICKS = 300

/** Settles the notes, round by round: yields the round's number, with the places in `ask.nodes`. */
export function* settleVaultGraphBlock({ nodes, links }: VaultGraphLayoutAsk): Generator<number> {
  const simulation = forceSimulation<VaultGraphLayoutNode>(nodes)
    .force('link', forceLink(links).id((node: VaultGraphLayoutNode) => node.id))
    .force('charge', forceManyBody().strength(-38))
    .force('center', forceCenter())
    // Dense link-bound clusters would collapse into overlapping blobs. A hard radius per note pushes
    // them apart into a readable disc; the spread-out ring lies beyond it and does not change.
    .force('collide', forceCollide((node: VaultGraphLayoutNode) => nodeRadiusBlock(node) + 5).strength(0.9))
    // Folder gravity: the folder pull shapes tight neighbourhoods, the project pull drifts sibling
    // folders near each other. Keyed on the region grouping, so a blob's shape matches its label.
    .force('folderCluster', makeCentroidForce(regionKeyOf, FOLDER_CLUSTER_STRENGTH))
    .force('projectCluster', makeCentroidForce(node => node.project, PROJECT_CLUSTER_STRENGTH))
    .stop()
  for (let round = 1; round <= LAYOUT_TICKS; round++) {
    simulation.tick()
    yield round
  }
}

/** Runs the rounds in pieces of `pieceMs`, answering in between, and waits while it is held. `onRound` says false to end it. */
export function settleInPiecesBlock(ask: VaultGraphLayoutAsk, pieceMs: number, onRound: (round: number) => boolean) {
  let held = false
  let goOn = () => {}
  void (async () => {
    let since = performance.now()
    for (const round of settleVaultGraphBlock(ask)) {
      if (!onRound(round)) return
      if (performance.now() - since < pieceMs) continue
      await new Promise(resolve => setTimeout(resolve, 0))
      while (held) await new Promise<void>(resolve => { goOn = resolve })
      since = performance.now()
    }
  })()
  return (hold: boolean) => { held = hold; if (!hold) goOn() }
}

/** The places as x, y, x, y…, in the order of the notes: small to hand from a worker to the page. */
export function layoutPlacesBlock(nodes: VaultGraphLayoutNode[]): Float32Array {
  const places = new Float32Array(nodes.length * 2)
  nodes.forEach((node, i) => { places[i * 2] = node.x ?? 0; places[i * 2 + 1] = node.y ?? 0 })
  return places
}
