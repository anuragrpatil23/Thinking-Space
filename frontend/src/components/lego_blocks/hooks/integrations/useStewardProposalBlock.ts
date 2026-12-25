import { useCallback, useEffect, useRef, useState } from 'react'
import { useTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
import {
  applyStewardMetadataToFileOrch,
  generateStewardMetadataSuggestionForFileOrch,
  type StewardMetadataSuggestion,
} from '@/services/orchestrators/stewardMetadataOrch'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'

export interface PurposeProposalState {
  suggestion: StewardMetadataSuggestion
  generatedAt: string
}

/** Whether the file is in the vault; `checking` until that is known. */
function useFileInVault(resolvedFilePath: string) {
  const [fileCheckLoading, setFileCheckLoading] = useState(false)
  const [fileAvailable, setFileAvailable] = useState(false)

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

  return { fileCheckLoading, fileAvailable }
}

interface StewardProposalOptions {
  resolvedFilePath: string
  onApplySuggestion?: (suggestion: StewardMetadataSuggestion) => void | Promise<void>
  onRunningChange?: (running: boolean) => void
}

/** One file's steward proposal: asked for, edited, then accepted or rejected. */
export function useStewardProposalBlock({ resolvedFilePath, onApplySuggestion, onRunningChange }: StewardProposalOptions) {
  const { fileCheckLoading, fileAvailable } = useFileInVault(resolvedFilePath)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [proposal, setProposal] = useState<PurposeProposalState | null>(null)
  const [proposalEditMode, setProposalEditMode] = useState(false)

  useEffect(() => {
    onRunningChange?.(loading)
  }, [loading, onRunningChange])

  useEffect(() => {
    return () => {
      onRunningChange?.(false)
    }
  }, [onRunningChange])

  /** The file that is open now: an answer about the one before is not shown on it, nor written into it. */
  const openFile = useRef(resolvedFilePath)
  useEffect(() => {
    openFile.current = resolvedFilePath
    return () => { openFile.current = '' }
  }, [resolvedFilePath])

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
      if (openFile.current !== resolvedFilePath) return
      setProposal({
        suggestion,
        generatedAt: new Date().toISOString(),
      })
      setProposalEditMode(false)
      const source = suggestion.usedAi
        ? `AI (${suggestion.provider}${suggestion.model ? `/${suggestion.model}` : ''})`
        : 'heuristics'
      if (suggestion.aiProblem) setError(`This is a guess from the file’s name and words. The AI could not be used: ${suggestion.aiProblem}`)
      else setMessage(`Generated purpose proposal from ${source}. Review and accept or reject.`)
    } catch (err) {
      if (openFile.current === resolvedFilePath) setError(err instanceof Error ? err.message : 'Failed to generate steward metadata')
    } finally {
      if (openFile.current === resolvedFilePath) setLoading(false)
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

  const normalizeProposal = useCallback(() => {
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
  }, [])

  return {
    fileCheckLoading, fileAvailable, loading, error, message,
    proposal, proposalEditMode, setProposalEditMode,
    generateProposal, accepting, dismissProposal, updateProposalSuggestion, normalizeProposal,
  }
}
