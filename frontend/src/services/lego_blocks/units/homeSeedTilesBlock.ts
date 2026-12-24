import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'

const byFinger = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true

/** What a new Home board starts with. The board writes them to its file by itself, so a file alone does not say
 *  that somebody used the board. */
export const HOME_SEED_TILES_BLOCK: CanvasTile[] = [
  {
    id: 'seed-1',
    type: 'post-it',
    x: 480,
    y: 780,
    w: 280,
    h: 280,
    text: byFinger ? 'press and hold empty space to make a new one' : 'double-click empty space to make a new one',
    color: 'yellow',
    locked: true,
  },
  {
    id: 'seed-2',
    type: 'post-it',
    x: 1520,
    y: 1070,
    w: 280,
    h: 320,
    text: `${byFinger ? 'press and hold' : 'right-click'} and "Add from Thinking Space" to pull a note onto the board`,
    color: 'pink',
    locked: true,
  },
  {
    id: 'seed-3',
    type: 'post-it',
    x: 200,
    y: 1660,
    w: 280,
    h: 280,
    text: '',
    color: 'blue',
    locked: true,
  },
  {
    id: 'seed-4',
    type: 'widget',
    x: 2620,
    y: 1130,
    w: 370,
    h: 262,
    widgetId: 'latest-notes',
    name: 'Latest notes',
    locked: true,
  },
]

const textOf = (tile: CanvasTile) => (tile.type === 'post-it' ? tile.text : tile.type)

/** Where a starter stood in boards written before 2026-12-25: over the moon and its two figures. */
const OLD_PLACES: Record<string, { x: number; y: number }> = { 'seed-2': { x: 2080, y: 780 } }

/** Nothing on the board but what it started with, as it was. */
export const isUntouchedBoardBlock = (tiles: CanvasTile[]): boolean => tiles.every(tile =>
  HOME_SEED_TILES_BLOCK.some(seed => seed.id === tile.id && textOf(seed) === textOf(tile)
    && [seed, OLD_PLACES[seed.id]].some(place => place?.x === tile.x && place.y === tile.y)))
