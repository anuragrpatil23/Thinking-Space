import type { Components } from 'react-markdown'
import { cn } from '@/lib/utils'

// How a table written in a note looks when it is read, in one place: the same
// hairlines, heading and spacing as the kit's DataTableBlock. MarkdownTextBlock
// uses it; a page with a markdown renderer of its own (a textbook chapter, a
// lab book entry) spreads it into its `components`.
//
// For rows the app holds as data, use DataTableBlock: this is for a table that
// exists only as text.

export interface MarkdownTableLookBlock {
  /** `lines`: no box, for running text. `panel`: in a hairline frame, for a page of results. */
  look?: 'lines' | 'panel'
  /** Type size; `inherit` follows the text around it. */
  size?: 'caption' | 'label' | 'body' | 'inherit'
  /** Classes for the box round it: its margins. */
  className?: string
}

const SIZE = { caption: 'text-caption', label: 'text-label', body: 'text-body', inherit: '' } as const

/** The box and table element, for a renderer that draws some tables another way. */
export function MarkdownTableBlock({ look = 'lines', size = 'body', className, children }: MarkdownTableLookBlock & { children?: React.ReactNode }) {
  return (
    <div className={cn('overflow-x-auto', look === 'panel' && 'rounded-control shadow-hairline', className)}>
      {/* In running text no wider than it needs past a column of words, so that the eye can follow a row. */}
      <table className={cn(look === 'panel' ? 'w-full' : 'min-w-[min(100%,42.5rem)]', 'border-collapse leading-snug tabular-nums', SIZE[size])}>{children}</table>
    </div>
  )
}

const DATE_ONLY = /^\s*\d{1,4}([-/.])\d{1,2}\1\d{1,4}\s*$/
/** Keeps a cell that holds only a date (2026-10-31, 31/10/2026) on one line: on a phone it broke at its hyphens. */
export function dateCellStyleBlock(children: React.ReactNode): React.CSSProperties | undefined {
  const text = Array.isArray(children) && children.length === 1 ? children[0] : children
  return typeof text === 'string' && DATE_ONLY.test(text) ? { whiteSpace: 'nowrap' } : undefined
}

/** The `table`, `th` and `td` of a react-markdown `components`, in the kit's table look. */
export function markdownTableComponentsBlock(look: MarkdownTableLookBlock = {}): Pick<Components, 'table' | 'th' | 'td'> {
  const pad = look.look === 'panel' ? 'px-3 py-2' : look.size === 'caption' ? 'px-1.5 py-1' : 'px-2.5 py-1.5'
  return {
    table: ({ children }) => <MarkdownTableBlock {...look}>{children}</MarkdownTableBlock>,
    th: ({ children, style }) => <th style={style} className={cn(pad, 'border-b border-foreground/20 text-left align-bottom font-semibold')}>{children}</th>,
    td: ({ children, style }) => <td style={{ ...style, ...dateCellStyleBlock(children) }} className={cn(pad, 'border-b border-foreground/10 align-top', look.look === 'panel' && '[tr:last-child>&]:border-b-0')}>{children}</td>,
  }
}
