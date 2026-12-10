// The registry of part kinds: every kind a method file may name, with all that the format and the layout
// need to know about it (what it gives and reads, its size, drawing, card and numbers). The format asks it
// what a part gives and may read; the layout asks it for sizes and drawings. Neither holds a list of kinds
// of its own, so a new kind is one entry here and no change anywhere else. Pure.
import type { MethodGivesBlock, MethodPartBlock, MethodPartKind } from './methodDiagramFormatBlock'
import type { ModelDiagramCardItemBlock } from './modelDiagramLayoutBlock'
import type { MethodPartContextBlock, MethodPartKindBlock, MethodPartSizingBlock, MethodShapeBlock } from './methodDiagramPartsBlock'
import { METHOD_WORD_KINDS_BLOCK } from './methodDiagramWordKindsBlock'
import { TRAINING_BACK_DRAWINGS_BLOCK, TRAINING_BACK_KINDS_BLOCK } from './trainingMethodBackKindsBlock'
import { TRAINING_FORWARD_DRAWINGS_BLOCK, TRAINING_FORWARD_KINDS_BLOCK } from './trainingMethodForwardKindsBlock'
import { TRAINING_SURFACE_KINDS_BLOCK } from './trainingMethodSurfaceKindsBlock'

export const METHOD_PART_REGISTRY_BLOCK: Record<MethodPartKind, MethodPartKindBlock> = {
  ...METHOD_WORD_KINDS_BLOCK,
  ...TRAINING_FORWARD_KINDS_BLOCK,
  ...TRAINING_SURFACE_KINDS_BLOCK,
  ...TRAINING_BACK_KINDS_BLOCK,
  // the kinds that have a second drawing of the same meaning, chosen by a part's `as`
  text: { ...METHOD_WORD_KINDS_BLOCK.text, as: TRAINING_FORWARD_DRAWINGS_BLOCK.text },
  chances: { ...METHOD_WORD_KINDS_BLOCK.chances, as: TRAINING_FORWARD_DRAWINGS_BLOCK.chances },
  mark: { ...METHOD_WORD_KINDS_BLOCK.mark, as: TRAINING_FORWARD_DRAWINGS_BLOCK.mark },
  model: { ...METHOD_WORD_KINDS_BLOCK.model, as: TRAINING_BACK_DRAWINGS_BLOCK.model },
  combine: { ...METHOD_WORD_KINDS_BLOCK.combine, as: TRAINING_BACK_DRAWINGS_BLOCK.combine },
  update: { ...METHOD_WORD_KINDS_BLOCK.update, as: TRAINING_BACK_DRAWINGS_BLOCK.update },
}

/** The entry that draws a part: its kind's, or the one its `as` chooses. Null for a kind, or an `as`, that is not registered. */
export function methodPartKindBlock(part: Pick<MethodPartBlock, 'kind' | 'as'>): MethodPartKindBlock | null {
  const kind = (METHOD_PART_REGISTRY_BLOCK as Record<string, MethodPartKindBlock | undefined>)[part.kind] ?? null
  if (!kind || part.as === undefined) return kind
  return kind.as?.[String(part.as)] ?? null
}
const kindOf = (part: MethodPartBlock) => methodPartKindBlock(part)!

/** The drawings a kind has besides its own, by the name a part's `as` gives them. */
export function methodPartDrawingsBlock(kind: string): string[] {
  return Object.keys((METHOD_PART_REGISTRY_BLOCK as Record<string, MethodPartKindBlock | undefined>)[kind]?.as ?? {})
}

export const methodPartGivesBlock = (part: MethodPartBlock): MethodGivesBlock => kindOf(part).gives(part)
/** What is wrong with what a part reads, or null. `gives` is what each part in its `in` gives. */
export const methodPartReadsBlock = (part: MethodPartBlock, gives: MethodGivesBlock[]): string | null => kindOf(part).reads(part, gives, `it reads ${gives.length ? gives.join(', ') : 'nothing'}`)
export const methodPartSizeBlock = (part: MethodPartBlock, c: MethodPartSizingBlock): MethodShapeBlock | null => kindOf(part).size(part, c)
/** Draw one part, its middle at (cx, cy). */
export const drawMethodPartBlock = (part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void => kindOf(part).draw(part, cx, cy, c)
/** What a part's numbers come to, for the card: only what is worked out from them. */
export const methodPartCardBlock = (part: MethodPartBlock, c: MethodPartContextBlock): ModelDiagramCardItemBlock[] => kindOf(part).card(part, c)
/** A part's numbers in full, for the numbers panel; null for a part that has none to list. */
export const methodPartTableBlock = (part: MethodPartBlock, c: MethodPartContextBlock): ModelDiagramCardItemBlock[] | null => kindOf(part).table?.(part, c) ?? null
