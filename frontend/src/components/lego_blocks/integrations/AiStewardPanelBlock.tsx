import { useCallback, useEffect, useState } from 'react'
import { useTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
import { Sparkles } from 'lucide-react'
import {
  applyStewardMetadataToFileOrch,
  generateStewardMetadataSuggestionForFileOrch,
  type StewardMetadataSuggestion,
} from '@/services/orchestrators/stewardMetadataOrch'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { cn } from '@/lib/utils'
import { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { TextAreaFieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

interface AiStewardPanelBlockProps {
  filePath?: string
  disabled?: boolean
  onApplySuggestion?: (suggestion: StewardMetadataSuggestion) => void | Promise<void>
  onRunningChange?: (running: boolean) => void
  className?: string
  showMissingFileMessage?: boolean
}

interface PurposeProposalState {
  suggestion: StewardMetadataSuggestion
  generatedAt: string
}

/** The proposal editor's fields: the kit's labelled fields. */
function ProposalTextField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (next: string) => void; disabled?: boolean }) {
  return <TextAreaFieldBlock label={label} value={value} onChange={onChange} disabled={disabled} rows={3} />
}

function ProposalLineField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (next: string) => void; disabled?: boolean }) {
  return <TextFieldBlock label={label} value={value} onChange={onChange} disabled={disabled} />
}

function parseTagsInput(raw: string): string[] {
  return raw
    .split(',')
    .map(tag => tag.trim())
    .filter(Boolean)
}

export default function AiStewardPanelBlock({
  filePath,
  disabled = false,
  onApplySuggestion,
  onRunningChange,
  className,
  showMissingFileMessage = true,
}: AiStewardPanelBlockProps) {
  const resolvedFilePath = (filePath ?? '').trim()
  const [fileCheckLoading, setFileCheckLoading] = useState(false)
  const [fileAvailable, setFileAvailable] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [proposal, setProposal] = useState<PurposeProposalState | null>(null)
  const [proposalEditMode, setProposalEditMode] = useState(false)

  useEffect(() => {
    if (!resolvedFilePath) {
      setFileCheckLoading(false)
      setFileAvailable(false)
      return
    }

    let cancelled = false
    setFileCheckLoading(true)
    void (async () => {
      try {
        const fs = getVaultFS()
        const exists = await fs.exists(resolvedFilePath)
        if (cancelled) return
        setFileAvailable(Boolean(exists))
      } catch {
        if (cancelled) return
        setFileAvailable(false)
      } finally {
        if (!cancelled) setFileCheckLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [resolvedFilePath])

  useEffect(() => {
    onRunningChange?.(loading)
  }, [loading, onRunningChange])

  useEffect(() => {
    return () => {
      onRunningChange?.(false)
    }
  }, [onRunningChange])

  useEffect(() => {
    setLoading(false)
    setError(null)
    setMessage(null)
    setProposal(null)
    setProposalEditMode(false)
  }, [resolvedFilePath, fileAvailable])

  useEffect(() => {
    if (!message) return
    const timeoutId = window.setTimeout(() => {
      setMessage(null)
    }, 2800)
    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [message])

  const generateProposal = useCallback(async () => {
    if (!resolvedFilePath || !fileAvailable) return
    setLoading(true)
    setError(null)
    setMessage(null)
    try {
      const suggestion = await generateStewardMetadataSuggestionForFileOrch(resolvedFilePath)
      setProposal({
        suggestion,
        generatedAt: new Date().toISOString(),
      })
      setProposalEditMode(false)
      const source = suggestion.usedAi
        ? `AI (${suggestion.provider}${suggestion.model ? `/${suggestion.model}` : ''})`
        : 'heuristics'
      setMessage(`Generated purpose proposal from ${source}. Review and accept or reject.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate steward metadata')
    } finally {
      setLoading(false)
    }
  }, [fileAvailable, resolvedFilePath])

  const acceptProposal = useCallback(async () => {
    if (!proposal) return
    try {
      if (onApplySuggestion) {
        await onApplySuggestion(proposal.suggestion)
      } else if (resolvedFilePath && fileAvailable) {
        await applyStewardMetadataToFileOrch({
          filePath: resolvedFilePath,
          summary: proposal.suggestion.summary,
          tags: proposal.suggestion.tags,
          suggestedEpicKey: proposal.suggestion.suggestedEpicKey,
          suggestedIdeaKey: proposal.suggestion.suggestedIdeaKey,
        })
      } else {
        throw new Error('Cannot apply steward proposal without a saved file.')
      }
      setProposal(null)
      setError(null)
      setMessage('Applied purpose proposal.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply purpose proposal')
    }
  }, [fileAvailable, onApplySuggestion, proposal, resolvedFilePath])
  const accepting = useTabTaskBlock(acceptProposal)

  const dismissProposal = useCallback(() => {
    if (!proposal) return
    setProposal(null)
    setProposalEditMode(false)
    setError(null)
    setMessage(onApplySuggestion ? 'Rejected purpose proposal.' : 'Dismissed purpose proposal.')
  }, [onApplySuggestion, proposal])

  const updateProposalSuggestion = useCallback((patch: Partial<StewardMetadataSuggestion>) => {
    setProposal((current) => {
      if (!current) return current
      return {
        ...current,
        suggestion: {
          ...current.suggestion,
          ...patch,
        },
      }
    })
  }, [])

  if (!resolvedFilePath || (!fileCheckLoading && !fileAvailable)) {
    if (!showMissingFileMessage) return null
    return (
      <div className={cn('text-label text-muted-foreground', className)}>
        AI Steward is hidden for raw content. Save or open an existing file path to enable steward proposals.
      </div>
    )
  }

  if (fileCheckLoading) {
    return (
      <StateLineBlock kind="waiting" inline className={className}>Checking the file for AI Steward</StateLineBlock>
    )
  }

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-reading leading-5 font-medium text-foreground">
          AI Steward
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => { void generateProposal() }}
          disabled={disabled}
          busy={loading}
          title="Generate steward purpose metadata for this file"
        >
          <Sparkles />
          Purpose for This File
        </Button>
      </div>
      <div className="text-label leading-4 text-muted-foreground">
        Steward generates metadata proposal for the file based on its understanding.
      </div>

      {message && (
        <StateLineBlock kind="done" inline>{message}</StateLineBlock>
      )}

      {error && (
        <StateLineBlock kind="failed" inline>{error}</StateLineBlock>
      )}

      {proposal && (
        <div className="space-y-2 rounded-control bg-muted/60 px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-label leading-4 font-semibold text-muted-foreground">
              Purpose proposal
            </div>
            <div className="flex items-center gap-2">
              <div className="text-caption text-muted-foreground">
                {new Date(proposal.generatedAt).toLocaleString()}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setProposalEditMode(prev => !prev)}
                onPointerEnter={preloadInlineEditorBlock}
                disabled={disabled}
              >
                {proposalEditMode ? 'Done' : 'Edit'}
              </Button>
            </div>
          </div>

          {proposalEditMode ? (
            <>
              <ProposalTextField
                label="Summary"
                value={proposal.suggestion.summary}
                onChange={(next) => updateProposalSuggestion({ summary: next })}
                disabled={disabled}
              />

              <div className="space-y-1">
                <ProposalLineField
                  label="Tags (comma separated)"
                  value={proposal.suggestion.tags.join(', ')}
                  onChange={(next) => updateProposalSuggestion({ tags: parseTagsInput(next) })}
                  disabled={disabled}
                />
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <ProposalLineField
                    label="Suggested epic key"
                    value={proposal.suggestion.suggestedEpicKey ?? ''}
                    onChange={(next) => updateProposalSuggestion({ suggestedEpicKey: next.trim() || undefined })}
                    disabled={disabled}
                  />
                </div>
                <div className="space-y-1">
                  <ProposalLineField
                    label="Suggested idea key"
                    value={proposal.suggestion.suggestedIdeaKey ?? ''}
                    onChange={(next) => updateProposalSuggestion({ suggestedIdeaKey: next.trim() || undefined })}
                    disabled={disabled}
                  />
                </div>
              </div>

              <ProposalTextField
                label="Rationale"
                value={proposal.suggestion.rationale}
                onChange={(next) => updateProposalSuggestion({ rationale: next })}
                disabled={disabled}
              />
            </>
          ) : (
            <>
              <p className="text-label leading-4 text-foreground">{proposal.suggestion.summary}</p>

              {(proposal.suggestion.tags?.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-1">
                  {proposal.suggestion.tags.map((tag) => (
                    <ChipBadgeBlock key={tag} tone="neutral" size="sm">{tag}</ChipBadgeBlock>
                  ))}
                </div>
              )}

              <div className="text-caption text-muted-foreground">
                Suggested epic: {proposal.suggestion.suggestedEpicKey || 'none'} | Suggested idea: {proposal.suggestion.suggestedIdeaKey || 'none'}
              </div>

              <div className="text-caption text-muted-foreground">
                {proposal.suggestion.rationale}
              </div>
            </>
          )}

          {proposalEditMode && (
            <div className="flex items-center justify-between gap-2">
              <div className="text-caption text-muted-foreground">
                Edit before applying.
              </div>
              <Button variant="outline" size="sm"
                type="button"
                onClick={() => {
                  setProposal((current) => {
                    if (!current) return current
                    return {
                      ...current,
                      suggestion: {
                        ...current.suggestion,
                        summary: current.suggestion.summary.trim(),
                        rationale: current.suggestion.rationale.trim(),
                        tags: current.suggestion.tags.map(tag => tag.trim()).filter(Boolean),
                      },
                    }
                  })
                }}
                disabled={disabled}
              >
                Normalize Fields
              </Button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <Button type="button" size="sm" busy={accepting.busy} onClick={() => { void accepting.run() }} disabled={disabled}>
              Accept
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={dismissProposal} disabled={disabled || accepting.busy}>
              Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
