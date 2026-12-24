import { useMemo } from 'react'
import { buildAiAssistDiffBlock } from '@/services/lego_blocks/units/aiAssistDiffBlock'
import { buildWordDiffOpsBlock } from '@/services/lego_blocks/units/lineDiffBlock'

function diffRowClass(kind: 'unchanged' | 'changed' | 'added' | 'removed'): string {
  if (kind === 'unchanged') return ''
  if (kind === 'added') return 'bg-success-vivid/10'
  if (kind === 'removed') return 'bg-destructive-vivid/10'
  return 'bg-warning-vivid/10'
}

function renderChangedLine(before: string, after: string, side: 'before' | 'after') {
  const ops = buildWordDiffOpsBlock(before, after)
  const visible = ops.filter((op) => (
    op.kind === 'equal'
    || (side === 'before' && op.kind === 'removed')
    || (side === 'after' && op.kind === 'added')
  ))

  if (visible.length === 0) return '\u00a0'

  return visible.map((op, index) => {
    if (op.kind === 'equal') {
      return <span key={`${index}-eq`}>{op.text}</span>
    }
    if (side === 'before' && op.kind === 'removed') {
      return (
        <span key={`${index}-rm`} className="rounded bg-destructive-vivid/25 px-0.5 line-through">
          {op.text}
        </span>
      )
    }
    if (side === 'after' && op.kind === 'added') {
      return (
        <span key={`${index}-ad`} className="rounded bg-success-vivid/25 px-0.5">
          {op.text}
        </span>
      )
    }
    return null
  })
}

interface TextDiffTableBlockProps {
  originalContent: string
  suggestedContent: string
  maxRows?: number
  includeUnchanged?: boolean
  title?: string
  emptyMessage?: string
}

export default function TextDiffTableBlock({
  originalContent,
  suggestedContent,
  maxRows = 4000,
  includeUnchanged = true,
  title = 'Diff summary',
  emptyMessage = 'No line-level differences to display.',
}: TextDiffTableBlockProps) {
  const diff = useMemo(
    () => buildAiAssistDiffBlock(originalContent, suggestedContent, maxRows, { includeUnchanged }),
    [includeUnchanged, maxRows, originalContent, suggestedContent],
  )

  return (
    <div className="space-y-2">
      <div className="text-label leading-4 text-muted-foreground">
        {title}
        :
        {' '}
        <span className="text-foreground">changed lines {diff.summary.changed}</span>
        {' • '}
        <span className="text-foreground">added lines {diff.summary.added}</span>
        {' • '}
        <span className="text-foreground">removed lines {diff.summary.removed}</span>
        {diff.truncated && ` • showing first ${diff.rows.length} changes`}
      </div>

      <div className="max-h-56 overflow-auto rounded-md border border-border/50 bg-background/70">
        {diff.rows.length === 0 ? (
          <div className="px-3 py-2 text-label leading-4 text-muted-foreground">{emptyMessage}</div>
        ) : (
          <table className="w-full border-collapse text-label leading-4">
            <thead>
              <tr className="border-b border-border/60 bg-muted/30 text-left text-muted-foreground">
                <th className="w-14 px-2 py-1.5 font-medium">Line</th>
                <th className="w-[43%] px-2 py-1.5 font-medium">Before</th>
                <th className="w-[43%] px-2 py-1.5 font-medium">After</th>
              </tr>
            </thead>
            <tbody>
              {diff.rows.map((row, index) => (
                <tr key={`${index}-${row.lineNumber}-${row.kind}`} className={`border-b border-border/40 align-top ${diffRowClass(row.kind)}`}>
                  <td className="px-2 py-1.5 font-mono text-muted-foreground">{row.lineNumber}</td>
                  <td className="px-2 py-1.5 font-mono whitespace-pre-wrap break-words text-foreground">
                    {row.kind === 'changed' ? renderChangedLine(row.before, row.after, 'before') : (row.before || '\u00a0')}
                  </td>
                  <td className="px-2 py-1.5 font-mono whitespace-pre-wrap break-words text-foreground">
                    {row.kind === 'changed' ? renderChangedLine(row.before, row.after, 'after') : (row.after || '\u00a0')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
