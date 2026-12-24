import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'

const FINITE = (value: unknown, instead: number) => (typeof value === 'number' && Number.isFinite(value) ? value : instead)

/**
 * The cards of a board's file, which agents and other versions of the app write too. What every card
 * needs to be drawn is there afterwards, and each has a name of its own: with two of one name, a change
 * to one was made to both. All else stays as it is, known here or not. The same file gives the same cards.
 */
export function readCanvasTilesBlock(raw: readonly unknown[]): CanvasTile[] {
  const names = new Set<string>()
  return raw.flatMap((one, at) => {
    if (typeof one !== 'object' || one === null || Array.isArray(one)) return []
    const card = one as Record<string, unknown>
    let id = typeof card.id === 'string' && card.id ? card.id : `tile-at-${at}`
    while (names.has(id)) id = `${id}-again`
    names.add(id)
    return [{
      ...card,
      id,
      x: FINITE(card.x, 0),
      y: FINITE(card.y, 0),
      w: FINITE(card.w, 280),
      h: FINITE(card.h, 280),
      ...(card.type === 'post-it' && typeof card.text !== 'string' && { text: '' }),
      ...(card.type === 'note' && typeof card.filePath !== 'string' && { filePath: '' }),
    } as unknown as CanvasTile]
  })
}
