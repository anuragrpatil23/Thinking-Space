import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'

const same = (a: CanvasTile, b: CanvasTile) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The board to write when the file may have been written by another window or
 * computer since. `known` is what this window last read or wrote, so a
 * difference from it is this window's own change, and only those are applied.
 * A tile changed in both places keeps this window's version.
 */
export function mergeCanvasTilesBlock({ known, mine, disk }: {
  known: CanvasTile[]
  mine: CanvasTile[]
  disk: CanvasTile[]
}): CanvasTile[] {
  const knownById = new Map(known.map(tile => [tile.id, tile]))
  const diskById = new Map(disk.map(tile => [tile.id, tile]))
  const mineIds = new Set(mine.map(tile => tile.id))
  const merged = mine.flatMap((tile) => {
    const before = knownById.get(tile.id)
    if (!before || !same(before, tile)) return [tile]
    const now = diskById.get(tile.id)
    return now ? [now] : []
  })
  return [...merged, ...disk.filter(tile => !mineIds.has(tile.id) && !knownById.has(tile.id))]
}
