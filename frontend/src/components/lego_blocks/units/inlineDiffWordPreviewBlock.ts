import type { WordDiffOpBlock } from '@/services/lego_blocks/units/lineDiffBlock'

/** One side of a changed line in the editor's inline suggestion, word by word: what goes, or what comes, marked. */
export function appendInlineDiffWordPreviewBlock(
  container: HTMLElement,
  ops: WordDiffOpBlock[],
  side: 'before' | 'after',
): void {
  const visible = ops.filter((op) => (
    op.kind === 'equal'
    || (side === 'before' && op.kind === 'removed')
    || (side === 'after' && op.kind === 'added')
  ))
  if (visible.length === 0) {
    container.textContent = '\u00a0'
    return
  }
  for (const op of visible) {
    const span = document.createElement('span')
    span.textContent = op.text
    if (side === 'before' && op.kind === 'removed') {
      span.className = 'ts-ai-inline-diff-word-removed'
    } else if (side === 'after' && op.kind === 'added') {
      span.className = 'ts-ai-inline-diff-word-added'
    }
    container.append(span)
  }
}
