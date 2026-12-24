import { Sparkles } from 'lucide-react'
import type { StewardMetadataSuggestion } from '@/services/orchestrators/stewardMetadataOrch'
import { cn } from '@/lib/utils'
import { useStewardProposalBlock } from '@/components/lego_blocks/hooks/integrations/useStewardProposalBlock'
import StewardProposalCardBlock from '@/components/lego_blocks/integrations/StewardProposalCardBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

interface AiStewardPanelBlockProps {
  filePath?: string
  disabled?: boolean
  onApplySuggestion?: (suggestion: StewardMetadataSuggestion) => void | Promise<void>
  onRunningChange?: (running: boolean) => void
  className?: string
  showMissingFileMessage?: boolean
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
  const steward = useStewardProposalBlock({ resolvedFilePath, onApplySuggestion, onRunningChange })
  const { fileCheckLoading, fileAvailable, loading, error, message, generateProposal } = steward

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

      <StewardProposalCardBlock steward={steward} disabled={disabled} />
    </div>
  )
}
