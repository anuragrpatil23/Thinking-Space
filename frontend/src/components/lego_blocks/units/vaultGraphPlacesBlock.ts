// Gives the vault graph's notes their places. The layout runs once, beside the page, then every note is
// frozen (fx/fy): the timeline scrub is a pure filter over fixed positions, so dragging it costs nothing
// and the vault visibly grows into its final shape.

import type { layoutVaultGraphBlock } from '@/services/lego_blocks/integrations/vaultGraphLayoutBlock'
import type { VaultGraphData } from '@/services/orchestrators/vaultGraphOrch'

/** Where each note settled, by id; kept through a rebuild of the graph. */
export type VaultGraphPlacesBlock = Map<string, { x: number; y: number }>

/**
 * Notes already placed (cached data of an earlier visit, or a rebuild while kept mounted) stay where
 * they were. True when every one has a place: there is nothing to lay out.
 */
export function takeGraphPlacesBlock(data: VaultGraphData, places: VaultGraphPlacesBlock): boolean {
  let placed = 0
  for (const node of data.nodes) {
    const was = node.fx === undefined ? places.get(node.id) : undefined
    if (was) { node.x = node.fx = was.x; node.y = node.fy = was.y }
    if (node.fx !== undefined) placed++
  }
  return placed === data.nodes.length
}

/** Lays the notes out; `onPlaced` hears it several times, the last with `settled`. */
export function settleGraphBlock(layout: typeof layoutVaultGraphBlock, data: VaultGraphData, places: VaultGraphPlacesBlock, onPlaced: (settled: boolean) => void) {
  return layout(data.nodes, data.links, (at, settled) => {
    data.nodes.forEach((node, i) => {
      node.x = at[i * 2]
      node.y = at[i * 2 + 1]
      // Settled: from here on, scrubbing and filtering never shift a note under the person.
      if (settled) {
        node.fx = node.x
        node.fy = node.y
        places.set(node.id, { x: node.x, y: node.y })
      }
    })
    onPlaced(settled)
  })
}
