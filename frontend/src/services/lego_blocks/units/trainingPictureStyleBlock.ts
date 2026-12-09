// Colours of the training picture: one per area of the world, one per kind of
// piece. Mid tones, so the same colour reads on the light and the dark page.

const AREA_COLOURS: Record<string, string> = {
  algebra: '#3b82f6',
  arithmetic: '#f97316',
  calculus: '#a855f7',
  comparison: '#10b981',
  measurement: '#ca8a04',
  numbers: '#ef4444',
  polynomials: '#0891b2',
  probability: '#db2777',
}
const SPARE = ['#64748b', '#84cc16', '#f43f5e', '#8b5cf6']

export function areaColourBlock(area: string): string {
  if (AREA_COLOURS[area]) return AREA_COLOURS[area]
  let h = 0
  for (const ch of area) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return SPARE[h % SPARE.length]
}

const KIND_COLOURS: Record<string, string> = {
  word: '#6366f1',
  letter: '#14b8a6',
  digit: '#f59e0b',
  symbol: '#64748b',
  mark: '#a855f7',
}
export const kindColourBlock = (kind: string): string => KIND_COLOURS[kind] ?? '#94a3b8'
export const TRAINING_KIND_NAMES: Record<string, string> = { word: 'word', letter: 'letter', digit: 'digit', symbol: 'symbol', mark: 'mark' }

/** A piece as the picture prints it: spaces and marks made visible. */
export function pieceLabelBlock(piece: string): string {
  if (piece === ' ') return '␣'
  if (piece === '<end>') return 'end'
  if (piece === '<sep>') return 'sep'
  if (piece === '<pad>') return 'pad'
  return piece
}
