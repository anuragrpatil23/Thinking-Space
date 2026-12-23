import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { useMemo, useState, type ReactNode } from 'react'
import { Sparkles } from 'lucide-react'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import type { AiAssistAction } from '@/services/orchestrators/aiAssistOrch'
import type { AiAssistPromptHistoryEntryBlock } from '@/services/orchestrators/aiAssistPromptHistoryOrch'
import UniversalSearchBlock from '@/components/lego_blocks/integrations/UniversalSearchBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'

const AI_ASSIST_ACTIONS: Array<{ action: AiAssistAction; label: string }> = [
  { action: 'grammar', label: 'Grammar' },
  { action: 'clarity', label: 'Clarity' },
  { action: 'structure', label: 'Structure' },
  { action: 'tone', label: 'Tone' },
]

interface AiAssistControlsBlockProps {
  selectedProvider: string | null
  selectedModel: string | null
  showThinkToggle?: boolean
  thinkEnabled?: boolean
  onThinkEnabledChange?: (enabled: boolean) => void
  runningAction: AiAssistAction | null
  loading?: boolean
  disabled?: boolean
  onRun: (action: AiAssistAction) => void
  onRunCustomPrompt: (prompt: string) => void
  promptHistory?: AiAssistPromptHistoryEntryBlock[]
  statusPill?: { tone: 'neutral' | 'success' | 'error'; text: string } | null
  helperText?: string
  inlineReviewActionsSlot?: ReactNode
}

function formatPromptHistoryLastUsedBlock(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'recently'
  return date.toLocaleDateString(appLocaleBlock(), {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function AiAssistControlsBlock({
  selectedProvider,
  selectedModel,
  showThinkToggle = false,
  thinkEnabled = true,
  onThinkEnabledChange,
  runningAction,
  loading = false,
  disabled = false,
  onRun,
  onRunCustomPrompt,
  promptHistory = [],
  statusPill = null,
  helperText = 'Preview-first only. Suggestions never auto-save until you explicitly apply and save.',
  inlineReviewActionsSlot = null,
}: AiAssistControlsBlockProps) {
  const [customPrompt, setCustomPrompt] = useState('')
  const [selectedPreset, setSelectedPreset] = useState<AiAssistAction>('clarity')
  const [promptHistoryOpen, setPromptHistoryOpen] = useState(false)
  const searchablePromptHistory = useMemo(
    () => promptHistory.filter((entry) => entry.prompt.trim().length > 0),
    [promptHistory],
  )
  const unavailable = !selectedProvider || !selectedModel
  const actionDisabled = disabled || loading || unavailable || !!runningAction
  const canRunPrompt = !actionDisabled && customPrompt.trim().length > 0

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center text-sm font-medium text-foreground">AI assist</span>
        {statusPill && (
          <ChipBadgeBlock tone={statusPill.tone === 'success' ? 'good' : statusPill.tone === 'error' ? 'bad' : 'neutral'}>{statusPill.text}</ChipBadgeBlock>
        )}
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">
          Prompt
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <UniversalSearchBlock<AiAssistPromptHistoryEntryBlock>
            items={searchablePromptHistory}
            query={customPrompt}
            onQueryChange={setCustomPrompt}
            onSelect={(entry) => setCustomPrompt(entry.prompt)}
            getItemKey={(entry) => entry.id}
            getItemLabel={(entry) => entry.prompt}
            getItemDescription={(entry) => `Used ${entry.useCount}x • ${formatPromptHistoryLastUsedBlock(entry.lastUsedAt)}`}
            getItemSearchCandidates={(entry) => [entry.prompt]}
            placeholder="Ask AI what to change in this note. Example: tighten this into crisp action items."
            limit={20}
            showEmptyStateWhenOpen={false}
            dismissOnOutsideClick
            open={promptHistoryOpen}
            onOpenChange={setPromptHistoryOpen}
            allowCustomValue
            onSelectCustomValue={setCustomPrompt}
            closeOnSelect={false}
            onEscapeKeyDown={() => setPromptHistoryOpen(false)}
            disabled={actionDisabled}
            className="w-full"
            inputClassName="h-8 pl-8 pr-2.5 text-label"
<<<<<<< HEAD
            dropdownClassName="z-50 mt-1 rounded-panel border border-border/70 bg-background shadow-lg"
=======
            dropdownClassName="ltm-popover z-50 mt-1 rounded-panel"
>>>>>>> 1029791f
            listClassName="max-h-52 overflow-auto p-1"
            itemClassName="rounded-sm"
          />
          <Button
            type="button"
            onClick={() => onRunCustomPrompt(customPrompt.trim())}
            disabled={!canRunPrompt && runningAction !== 'custom'}
            busy={runningAction === 'custom'}
            variant="outline"
          >
            <Sparkles />
            Apply
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Presets</label>
        <div className="flex flex-wrap items-center gap-2">
          <WorkspaceSegmentedBlock
            ariaLabel="Preset"
            options={AI_ASSIST_ACTIONS.map(item => ({ value: item.action, label: item.label }))}
            value={selectedPreset}
            onChange={setSelectedPreset}
            disabled={actionDisabled}
          />
          <Button
            type="button"
            onClick={() => onRun(selectedPreset)}
            disabled={actionDisabled && runningAction !== selectedPreset}
            busy={runningAction === selectedPreset}
            variant="outline"
          >
            <Sparkles />
            {`Run ${AI_ASSIST_ACTIONS.find((item) => item.action === selectedPreset)?.label ?? 'Preset'}`}
          </Button>
        </div>
      </div>

      {showThinkToggle && (
        <label className="flex items-center justify-between rounded-control bg-muted/60 px-3 py-2">
          <div className="text-xs text-muted-foreground">Think before answering</div>
          <Switch
            checked={!!thinkEnabled}
            onCheckedChange={(checked) => onThinkEnabledChange?.(checked)}
            disabled={disabled || loading}
          />
        </label>
      )}

      {inlineReviewActionsSlot}

      <div className="text-xs text-muted-foreground">
        {helperText}
      </div>
    </div>
  )
}
