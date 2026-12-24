// An AI suggestion shown in the text itself: a box under each changed part, with
// its own words to change, accept or reject. Who decides, and what becomes of the
// text, is `useInlineDiffReviewBlock`.

import type { Range } from '@codemirror/state'
import { Decoration, WidgetType, type DecorationSet } from '@codemirror/view'

import { appendInlineDiffWordPreviewBlock } from '@/components/lego_blocks/units/inlineDiffWordPreviewBlock'
import {
  buildLineStartOffsetsBlock,
  lineStartFromOffsetsBlock,
  type InlineTextDiffRenderedHunkBlock,
  type renderInlineTextDiffBlock,
} from '@/services/lego_blocks/units/inlineTextDiffBlock'
import { buildWordDiffOpsBlock } from '@/services/lego_blocks/units/lineDiffBlock'

export interface InlineDiffWidgetActionsBlock {
  onAccept: (hunkId: string) => void
  onReject: (hunkId: string) => void
  onReset: (hunkId: string) => void
  onUpdateAfterLines: (hunkId: string, nextAfterLines: string[]) => void
}

function hunkLabelBlock(hunk: InlineTextDiffRenderedHunkBlock): string {
  if (hunk.kind === 'added') return 'Insert suggestion'
  if (hunk.kind === 'removed') return 'Delete suggestion'
  return 'Change suggestion'
}

class InlineDiffWidgetBlock extends WidgetType {
  constructor(
    private readonly hunk: InlineTextDiffRenderedHunkBlock,
    private readonly actions: InlineDiffWidgetActionsBlock,
  ) {
    super()
  }

  eq(other: InlineDiffWidgetBlock): boolean {
    return other.hunk.id === this.hunk.id
      && other.hunk.decision === this.hunk.decision
      && other.hunk.startLine === this.hunk.startLine
      && other.hunk.endLine === this.hunk.endLine
      && other.hunk.afterLines.join('\n') === this.hunk.afterLines.join('\n')
  }

  toDOM(): HTMLElement {
    const root = document.createElement('div')
    root.className = 'ts-ai-inline-diff-widget'

    const heading = document.createElement('div')
    heading.className = 'ts-ai-inline-diff-widget-heading'
    heading.textContent = `${hunkLabelBlock(this.hunk)} • ${this.hunk.decision}`
    root.append(heading)

    if (this.hunk.decision === 'pending') {
      const preview = document.createElement('div')
      preview.className = 'ts-ai-inline-diff-widget-preview'

      if (this.hunk.kind === 'changed' && this.hunk.beforeLines.length === 1 && this.hunk.afterLines.length === 1) {
        const wordDiffPreview = document.createElement('div')
        wordDiffPreview.className = 'ts-ai-inline-diff-widget-word-preview'
        const beforeWordLine = document.createElement('div')
        beforeWordLine.className = 'ts-ai-inline-diff-widget-word-before'
        const afterWordLine = document.createElement('div')
        afterWordLine.className = 'ts-ai-inline-diff-widget-word-after'
        const wordOps = buildWordDiffOpsBlock(this.hunk.beforeLines[0], this.hunk.afterLines[0])
        appendInlineDiffWordPreviewBlock(beforeWordLine, wordOps, 'before')
        appendInlineDiffWordPreviewBlock(afterWordLine, wordOps, 'after')
        wordDiffPreview.append(beforeWordLine, afterWordLine)
        preview.append(wordDiffPreview)
      }

      const afterInput = document.createElement('textarea')
      afterInput.className = 'ts-ai-inline-diff-widget-after-input'
      afterInput.value = this.hunk.afterLines.join('\n')
      afterInput.rows = 1
      afterInput.placeholder = '(empty)'
      const maxHeightPx = 448
      const autoResizeAfterInput = () => {
        afterInput.style.height = '0px'
        const nextHeight = Math.min(afterInput.scrollHeight, maxHeightPx)
        afterInput.style.height = `${nextHeight}px`
        afterInput.style.overflowY = afterInput.scrollHeight > maxHeightPx ? 'auto' : 'hidden'
      }
      const stopBubbling = (event: Event) => {
        event.stopPropagation()
      }
      afterInput.addEventListener('click', stopBubbling)
      afterInput.addEventListener('mousedown', stopBubbling)
      afterInput.addEventListener('keydown', stopBubbling)
      afterInput.addEventListener('input', () => {
        const nextValue = afterInput.value
        const nextAfterLines = nextValue.length === 0 ? [] : nextValue.split('\n')
        this.actions.onUpdateAfterLines(this.hunk.id, nextAfterLines)
        autoResizeAfterInput()
      })
      requestAnimationFrame(autoResizeAfterInput)
      preview.append(afterInput)
      root.append(preview)
    } else {
      const note = document.createElement('div')
      note.className = 'ts-ai-inline-diff-widget-note'
      note.textContent = this.hunk.decision === 'accepted'
        ? 'Accepted. Editor body shows applied text.'
        : 'Rejected. Editor body keeps original text.'
      root.append(note)
    }

    const actions = document.createElement('div')
    actions.className = 'ts-ai-inline-diff-widget-actions'

    if (this.hunk.decision === 'pending') {
      const acceptButton = document.createElement('button')
      acceptButton.type = 'button'
      acceptButton.textContent = 'Accept'
      acceptButton.className = 'ts-ai-inline-diff-widget-btn ts-ai-inline-diff-widget-btn-accept'
      acceptButton.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        this.actions.onAccept(this.hunk.id)
      })

      const rejectButton = document.createElement('button')
      rejectButton.type = 'button'
      rejectButton.textContent = 'Reject'
      rejectButton.className = 'ts-ai-inline-diff-widget-btn ts-ai-inline-diff-widget-btn-reject'
      rejectButton.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        this.actions.onReject(this.hunk.id)
      })
      actions.append(acceptButton, rejectButton)
    } else {
      const resetButton = document.createElement('button')
      resetButton.type = 'button'
      resetButton.textContent = 'Reset'
      resetButton.className = 'ts-ai-inline-diff-widget-btn ts-ai-inline-diff-widget-btn-reset'
      resetButton.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        this.actions.onReset(this.hunk.id)
      })
      actions.append(resetButton)
    }

    root.append(actions)
    return root
  }

  ignoreEvent(): boolean {
    return false
  }
}

/** The boxes and the coloured lines for `text`, which is the text of `render`. */
export function inlineDiffDecorationsBlock(
  text: string,
  render: ReturnType<typeof renderInlineTextDiffBlock>,
  actions: InlineDiffWidgetActionsBlock,
): DecorationSet {
  const offsets = buildLineStartOffsetsBlock(text)
  const ranges: Range<Decoration>[] = []
  for (const hunk of render.hunks) {
    // Anchor widgets at the end of the affected range so they render below the current line block.
    const anchor = lineStartFromOffsetsBlock(offsets, hunk.endLine, text.length)
    ranges.push(Decoration.widget({
      widget: new InlineDiffWidgetBlock(hunk, actions),
      side: 1,
      block: true,
    }).range(anchor))

    const lineClass = hunk.decision === 'accepted'
      ? 'ts-ai-inline-diff-line-accepted'
      : (hunk.decision === 'pending' && hunk.kind === 'added'
          ? 'ts-ai-inline-diff-line-pending-added'
          : '')
    if (!lineClass) continue
    for (let lineIndex = hunk.startLine; lineIndex < hunk.endLine; lineIndex += 1) {
      const lineStart = lineStartFromOffsetsBlock(offsets, lineIndex, text.length)
      ranges.push(Decoration.line({ class: lineClass }).range(lineStart))
    }
  }
  return Decoration.set(ranges, true)
}

/** Part of the editor's one theme (`richEditorThemeBlock`). */
export const inlineDiffThemeSpecBlock = (compactMobile: boolean) => ({
  '.ts-ai-inline-diff-widget': {
    margin: compactMobile ? '0.2rem 0.2rem 0.35rem 0' : '0.25rem 0.3rem 0.4rem 0',
    border: '1px solid hsl(var(--border) / 0.8)',
    borderRadius: '0.45rem',
    backgroundColor: 'hsl(var(--background))',
    padding: compactMobile ? '0.35rem' : '0.45rem',
    display: 'grid',
    gap: '0.3rem',
  },
  '.ts-ai-inline-diff-widget-heading': {
    fontSize: '0.72rem',
    lineHeight: '1rem',
    color: 'hsl(var(--muted-foreground))',
  },
  '.ts-ai-inline-diff-widget-preview': {
    display: 'grid',
    gap: '0.25rem',
  },
  '.ts-ai-inline-diff-widget-word-preview': {
    display: 'grid',
    gap: '0.2rem',
  },
  '.ts-ai-inline-diff-widget-word-before': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    whiteSpace: 'pre-wrap',
    backgroundColor: 'hsl(38 92% 50% / 0.09)',
    borderRadius: '0.35rem',
    padding: '0.3rem 0.4rem',
  },
  '.ts-ai-inline-diff-widget-word-after': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    whiteSpace: 'pre-wrap',
    backgroundColor: 'hsl(142 76% 36% / 0.12)',
    borderRadius: '0.35rem',
    padding: '0.3rem 0.4rem',
  },
  '.ts-ai-inline-diff-word-removed': {
    textDecoration: 'line-through',
    borderRadius: '0.2rem',
    backgroundColor: 'hsl(var(--destructive) / 0.25)',
    paddingInline: '0.1rem',
  },
  '.ts-ai-inline-diff-word-added': {
    borderRadius: '0.2rem',
    backgroundColor: 'hsl(142 76% 36% / 0.25)',
    paddingInline: '0.1rem',
  },
  '.ts-ai-inline-diff-widget-note': {
    fontSize: '0.72rem',
    lineHeight: '1rem',
    color: 'hsl(var(--muted-foreground))',
  },
  '.ts-ai-inline-diff-widget-before': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    whiteSpace: 'pre-wrap',
    backgroundColor: 'hsl(38 92% 50% / 0.09)',
    borderRadius: '0.35rem',
    padding: '0.3rem 0.4rem',
  },
  '.ts-ai-inline-diff-widget-after': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    whiteSpace: 'pre-wrap',
    backgroundColor: 'hsl(142 76% 36% / 0.12)',
    borderRadius: '0.35rem',
    padding: '0.3rem 0.4rem',
  },
  '.ts-ai-inline-diff-widget-after-input': {
    width: '100%',
    resize: 'none',
    minHeight: '2.2rem',
    maxHeight: '28rem',
    overflowY: 'hidden',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    whiteSpace: 'pre-wrap',
    backgroundColor: 'hsl(142 76% 36% / 0.12)',
    borderRadius: '0.35rem',
    border: '1px solid hsl(142 76% 36% / 0.28)',
    padding: '0.3rem 0.4rem',
  },
  '.ts-ai-inline-diff-widget-actions': {
    display: 'flex',
    gap: '0.35rem',
  },
  '.ts-ai-inline-diff-widget-btn': {
    border: '1px solid hsl(var(--border) / 0.9)',
    borderRadius: '0.35rem',
    backgroundColor: 'hsl(var(--background))',
    fontSize: '0.72rem',
    lineHeight: '1rem',
    padding: '0.2rem 0.45rem',
    cursor: 'default',
  },
  '.ts-ai-inline-diff-widget-btn-accept': {
    borderColor: 'hsl(142 76% 36% / 0.45)',
    color: 'hsl(142 76% 28%)',
  },
  '.ts-ai-inline-diff-widget-btn-reject': {
    borderColor: 'hsl(var(--destructive) / 0.45)',
    color: 'hsl(var(--destructive))',
  },
  '.ts-ai-inline-diff-widget-btn-reset': {
    color: 'hsl(var(--foreground))',
  },
  '.cm-line.ts-ai-inline-diff-line-accepted': {
    backgroundColor: 'hsl(142 76% 36% / 0.12)',
  },
  '.cm-line.ts-ai-inline-diff-line-pending-added': {
    backgroundColor: 'hsl(142 76% 36% / 0.08)',
  },
})
