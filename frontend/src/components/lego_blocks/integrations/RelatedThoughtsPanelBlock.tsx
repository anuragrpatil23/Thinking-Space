import { useEffect, useState } from 'react'
import { DataTableBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
import { TableCellBlock } from '@/components/lego_blocks/units/ui/DataTableNameCellBlock'
import { findRelated, type SimilarityMatch } from '@/services/lego_blocks/integrations/aiBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'

interface RelatedThoughtsPanelBlockProps {
  text: string
  enabled?: boolean
  disabled?: boolean
  sourceFilePath?: string
  limit?: number
  minChars?: number
  showTitle?: boolean
  className?: string
  onOpenPath?: (path: string) => void
  onOpenPathInNewTab?: (path: string) => void
}

export default function RelatedThoughtsPanelBlock({
  text,
  enabled = true,
  disabled = false,
  sourceFilePath,
  limit = 6,
  minChars = 24,
  showTitle = true,
  className,
  onOpenPath,
  onOpenPathInNewTab,
}: RelatedThoughtsPanelBlockProps) {
  const resolvedText = text.trim()
  const resolvedSourcePath = (sourceFilePath ?? '').trim()
  const normalizePathForCompare = (candidate: string): string => (
    candidate
      .trim()
      .replace(/\\/g, '/')
      .replace(/^\.?\//, '')
      .toLowerCase()
  )
  const [matches, setMatches] = useState<SimilarityMatch[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled || disabled) {
      setMatches([])
      setLoading(false)
      setError(null)
      return
    }

    if (resolvedText.length < minChars) {
      setMatches([])
      setLoading(false)
      setError(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    const timeoutId = window.setTimeout(() => {
      void (async () => {
        try {
          const related = await findRelated({
            text: resolvedText,
            sourceFilePath: resolvedSourcePath || undefined,
            preferredTypes: ['thought'],
            limit,
          })
          if (cancelled) return
          setMatches(related)
        } catch (err) {
          if (cancelled) return
          setError(err instanceof Error ? err.message : 'Failed to load related thoughts')
          setMatches([])
        } finally {
          if (!cancelled) setLoading(false)
        }
      })()
    }, 320)

    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
    }
  }, [disabled, enabled, limit, minChars, resolvedSourcePath, resolvedText])

  const isCurrent = (match: SimilarityMatch) => Boolean(resolvedSourcePath) && normalizePathForCompare(match.node.filePath) === normalizePathForCompare(resolvedSourcePath)
  return (
    <div className={cn('space-y-2', className)}>
      {showTitle && (
        <div className="text-reading leading-5 font-medium text-foreground">
          AI suggested related thoughts
        </div>
      )}
      {loading && (
        <StateLineBlock kind="waiting" inline>Finding related notes</StateLineBlock>
      )}
      {error && (
        <StateLineBlock kind="failed" inline>{error}</StateLineBlock>
      )}
      {!loading && !error && matches.length === 0 && (
        <StateLineBlock kind="empty" inline>Keep typing, and notes that share its words appear here.</StateLineBlock>
      )}
      {!loading && !error && matches.length > 0 && (
        <DataTableBlock
          dense
          tools={false}
          layoutId={false}
          rows={matches}
          rowKey={match => match.node.uuid}
          onRowClick={onOpenPath && ((match) => { if (!isCurrent(match)) onOpenPath(match.node.filePath) })}
          rowActions={onOpenPathInNewTab && (match => [{ key: 'tab', label: 'Open in a new tab', onClick: () => onOpenPathInNewTab(match.node.filePath) }])}
          columns={[
            { key: 'note', header: 'Note', value: match => match.node.title, cell: match => <TableCellBlock primary={`${match.node.title}${isCurrent(match) ? ' (open now)' : ''}`} secondary={match.node.filePath} /> },
            { key: 'score', header: 'Alike', width: '72px', align: 'right', value: match => match.normalizedScore, cell: match => `${Math.round(match.normalizedScore * 100)}%` },
            { key: 'why', header: 'Why', width: '34%', value: match => match.reasons.join(', '), cell: match => match.reasons.join(', ') || 'shared words' },
          ]}
        />
      )}
    </div>
  )
}
