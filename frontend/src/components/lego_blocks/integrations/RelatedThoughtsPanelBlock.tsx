import { useEffect, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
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
        <div className="overflow-x-auto rounded-control bg-card shadow-hairline">
          <table className="w-full min-w-[640px] table-fixed text-left text-label leading-4">
            <thead className="border-b border-border/50 bg-muted/20 text-caption text-muted-foreground">
              <tr>
                <th className="px-2.5 py-2 font-medium">Thought</th>
                <th className="px-2.5 py-2 font-medium">Path</th>
                <th className="px-2.5 py-2 font-medium">Score</th>
                <th className="px-2.5 py-2 font-medium">Signals</th>
                <th className="px-2.5 py-2 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((match) => {
                const isCurrentFile = Boolean(resolvedSourcePath)
                  && normalizePathForCompare(match.node.filePath) === normalizePathForCompare(resolvedSourcePath)
                const openDisabled = !onOpenPath || isCurrentFile
                return (
                  <tr key={match.node.uuid} className="border-b border-border/40 last:border-b-0">
                    <td className="px-2.5 py-2 align-top text-foreground">
                    <div className="truncate font-medium" title={match.node.title}>{match.node.title}</div>
                    </td>
                    <td className="px-2.5 py-2 align-top text-muted-foreground">
                    <div className="truncate" title={match.node.filePath}>{match.node.filePath}</div>
                    </td>
                    <td className="px-2.5 py-2 align-top text-muted-foreground">
                    {Math.round(match.normalizedScore * 100)}%
                    </td>
                    <td className="px-2.5 py-2 align-top text-muted-foreground">
                    <div className="line-clamp-2" title={match.reasons.join(', ') || 'lexical'}>
                      {match.reasons.join(', ') || 'lexical'}
                    </div>
                    </td>
                    <td className="px-2.5 py-2 align-top">
                      <Button
                        type="button"
                        onClick={(event) => {
                          if (openDisabled || !onOpenPath) return
                          if ((event.metaKey || event.ctrlKey) && onOpenPathInNewTab) {
                            onOpenPathInNewTab(match.node.filePath)
                            return
                          }
                          onOpenPath(match.node.filePath)
                        }}
                        disabled={openDisabled}
                        title={isCurrentFile ? 'Already open' : undefined}
                        variant="outline" size="sm"
                      >
                        {isCurrentFile ? 'Current file' : 'Open'}
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
