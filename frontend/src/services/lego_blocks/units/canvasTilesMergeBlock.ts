import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'

const same = (a: CanvasTile, b: CanvasTile) => JSON.stringify(a) === JSON.stringify(b)

function withChangesBlock(before: CanvasTile, mine: CanvasTile, now: CanvasTile): CanvasTile {
  if (mine.type !== now.type) return mine
  const [was, is] = [before, mine] as unknown as Record<string, unknown>[]
  const changed = [...new Set([...Object.keys(was), ...Object.keys(is)])].filter(key => JSON.stringify(was[key]) !== JSON.stringify(is[key]))
  return { ...now, ...Object.fromEntries(changed.map(key => [key, is[key]])) }
}

/**
 * The board to write when the file may have been written by another window or
 * computer since. `known` is what this window last read or wrote, so a
 * difference from it is this window's own change, and only those are applied.
 * A tile changed in both places gets this window's changes one by one: a card
 * moved here keeps the words written there. The same thing changed in both, or
 * a post-it that became a note in one of them, is as it is in this window.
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
    const now = diskById.get(tile.id)
    if (!before) return [tile]
    if (same(before, tile)) return now ? [now] : []
    return [now ? withChangesBlock(before, tile, now) : tile]
  })
  return [...merged, ...disk.filter(tile => !mineIds.has(tile.id) && !knownById.has(tile.id))]
}
