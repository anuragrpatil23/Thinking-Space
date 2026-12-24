// How the vault graph is being looked at: what is hidden, what is lit, and what the pointer and the
// person picked. One object per canvas, changed in place and read by every frame, so that scrubbing and
// hovering never rebuild the graph or its data.

import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

/** An emphasis lens: matching notes stay lit, the rest recede. */
export type VaultGraphEmphasis =
  | { mode: 'none' }
  /** AI-born notes whose last touch was also AI — not yet made human. */
  | { mode: 'unabsorbed' }
  /** An explicit set of node ids — the AI-activity card's day/session lens. */
  | { mode: 'nodes'; ids: ReadonlySet<string> }

export function vaultGraphEmphasisMatch(emphasis: VaultGraphEmphasis, node: VaultGraphNode): boolean {
  switch (emphasis.mode) {
    case 'none':
      return true
    case 'unabsorbed':
      return node.aiBorn && node.aiTouchMs > 0
    case 'nodes':
      return emphasis.ids.has(node.id)
  }
}

/** What the page says about the picture. */
export interface VaultGraphLookBlock {
  /** Notes born after this instant are hidden. */
  scrubMs: number
  hidden: ReadonlySet<string>
  /** Stroke color per project */
  colors: ReadonlyMap<string, string>
  isDark: boolean
  /** The timeline replay runs: a note just born flashes. */
  playing: boolean
  flashWindowMs: number
  emphasis: VaultGraphEmphasis
}

export interface VaultGraphViewBlock extends VaultGraphLookBlock {
  hover: VaultGraphNode | null
  // Focus survives hover=null so the dim can ease back out from the same
  // neighborhood instead of snapping.
  focusId: string | null
  focusNeighbors: Set<string>
  // Standing selection — its neighborhood stays lit (in accent colors) as a
  // frozen layer beneath the live hover highlight.
  selectedId: string | null
  selectedNeighbors: Set<string>
  /** 0 = idle, 1 = fully focused */
  dimEase: number
}

export const vaultGraphViewBlock = (look: VaultGraphLookBlock): VaultGraphViewBlock =>
  ({ ...look, hover: null, focusId: null, focusNeighbors: new Set(), selectedId: null, selectedNeighbors: new Set(), dimEase: 0 })

export const nodeShownBlock = (view: VaultGraphViewBlock, node: VaultGraphNode): boolean =>
  node.birthMs <= view.scrubMs && !view.hidden.has(node.project)

/** From the idle value to the focused one, as far as the dim has eased. */
export const dimmedBlock = (view: VaultGraphViewBlock, from: number, to: number): number => from + (to - from) * view.dimEase

// force-graph types link endpoints as string | number | node | undefined
// (ids before ingestion, node refs after).
type LinkEndpoint = VaultGraphNode | string | number | undefined

export interface GraphLinkBlock {
  source?: LinkEndpoint
  target?: LinkEndpoint
}

function endpointId(end: LinkEndpoint): string {
  return typeof end === 'object' && end !== null ? end.id : String(end ?? '')
}

export const linkTouchesBlock = (link: GraphLinkBlock, id: string | null): boolean => endpointId(link.source) === id || endpointId(link.target) === id

/** Both ends are notes (the graph has taken the link in) and `match` holds for both. */
export const bothEndsBlock = ({ source, target }: GraphLinkBlock, match: (node: VaultGraphNode) => boolean): boolean =>
  typeof source === 'object' && typeof target === 'object' && match(source) && match(target)

/** Each note's neighbours, by id. */
export function graphNeighboursBlock(links: readonly GraphLinkBlock[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>()
  const add = (from: string, to: string) => {
    const known = map.get(from)
    if (known) known.add(to)
    else map.set(from, new Set([to]))
  }
  for (const link of links) {
    const [a, b] = [endpointId(link.source), endpointId(link.target)]
    add(a, b)
    add(b, a)
  }
  return map
}
