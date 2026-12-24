// How a model drawing writes its numbers, and how many columns a row of numbers is drawn with. Pure.

/** A count, with its thousands apart. */
export const modelDiagramCountBlock = (n: number) => n.toLocaleString('en-US')

/** A signed number to two places, the way the drawing writes every value. */
export function modelDiagramSignedBlock(v: number): string {
  if (v === -Infinity) return '−∞'
  if (!Number.isFinite(v)) return '·'
  return (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2)
}

/**
 * How many columns of a row of `size` numbers are drawn. A log scale: every
 * doubling of the true size adds four columns (768 draws 8, 3,072 draws 16),
 * so a wide layer looks wider without becoming a pillar. The true size is
 * always written under the bar.
 */
export function modelDiagramColumnsBlock(size: number): number {
  if (size <= 32) return Math.max(1, size)
  const n = 2 * Math.round((4 * Math.log2(size) - 30.34) / 2)
  return Math.max(4, Math.min(32, n))
}
