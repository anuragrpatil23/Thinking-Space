// The AI panel above the note's text: the model, suggestions for the properties,
// notes like this one, and help with the words. What it knows of a run outlives
// it (`assist`, `review`): closing the panel ends neither.

import { useLayoutEffect, useRef, useState, type ComponentProps } from 'react'

import type { useAiAssistRuntimeBlock } from '@/components/lego_blocks/hooks/integrations/useAiAssistRuntimeBlock'
import type { InlineDiffReviewBlock } from '@/components/lego_blocks/hooks/shared/useInlineDiffReviewBlock'
import AiAssistControlsBlock from '@/components/lego_blocks/integrations/AiAssistControlsBlock'
import AiAssistReviewBlock from '@/components/lego_blocks/integrations/AiAssistReviewBlock'
import AiStewardPanelBlock from '@/components/lego_blocks/integrations/AiStewardPanelBlock'
import RelatedThoughtsPanelBlock from '@/components/lego_blocks/integrations/RelatedThoughtsPanelBlock'
import { NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { BannerBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { cn } from '@/lib/utils'
import type { AiProvider } from '@/services/orchestrators/chatOrch'

type StewardProps = ComponentProps<typeof AiStewardPanelBlock>
type RelatedProps = ComponentProps<typeof RelatedThoughtsPanelBlock>

type Assist = ReturnType<typeof useAiAssistRuntimeBlock>

/** Which model answers, what is running, and how the last run went. */
function ModelRow({ assist, disabled, stewardRunning }: { assist: Assist; disabled: boolean; stewardRunning: boolean }) {
  const {
    aiSelectionLoading, assistResultPill, assistRunningAction, providerOptions, selectedModel, selectedProvider,
    setSelectedProvider, setThinkEnabled, showThinkToggle, thinkEnabled,
  } = assist
  const running = aiSelectionLoading ? 'resolving model'
    : stewardRunning ? 'steward running'
      : assistRunningAction ? `assist running: ${assistRunningAction}`
        : null

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-border/50 bg-background/70 px-2 py-1">
      {selectedProvider && selectedModel ? (
        <div className="inline-flex min-w-0 items-center gap-1">
          <NativeSelectBlock
            bare
            aria-label="AI provider"
            value={selectedProvider}
            onChange={event => setSelectedProvider(event.target.value as AiProvider)}
            disabled={aiSelectionLoading || disabled}
            className="h-6 max-w-[12rem] text-label leading-4 [field-sizing:content] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:text-lead [@media(pointer:coarse)]:leading-6"
          >
            {providerOptions.map(({ provider, label, available }) => <option key={provider} value={provider} disabled={!available}>{label}</option>)}
          </NativeSelectBlock>
          <span className="text-label leading-4 text-foreground">/</span>
          <span className="max-w-[12rem] truncate text-label leading-4 text-foreground">{selectedModel}</span>
        </div>
      ) : (
        <span className="text-label leading-4 text-foreground">No AI provider</span>
      )}
      <span className={cn(
        'text-label leading-4',
        running ? 'text-warning' : 'text-muted-foreground',
      )}>
        {`State: ${running ?? 'idle'}`}
      </span>
      {showThinkToggle && (
        <label className="ml-auto inline-flex items-center gap-1.5">
          <span className="text-label leading-4 text-muted-foreground">Think</span>
          <Switch
            checked={!!thinkEnabled}
            onCheckedChange={(checked) => setThinkEnabled(checked)}
            disabled={aiSelectionLoading || disabled}
            className="h-5 w-9 [&>span]:h-4 [&>span]:w-4 [&>span[data-state=checked]]:translate-x-4"
          />
        </label>
      )}
      {assistResultPill && (
        <StateLineBlock inline kind={assistResultPill.tone === 'success' ? 'done' : assistResultPill.tone === 'error' ? 'failed' : 'empty'}>{assistResultPill.text}</StateLineBlock>
      )}
    </div>
  )
}

/** While a suggestion is reviewed in the text: how far it is, and all of it at once. */
function ReviewActions({ review, summary }: { review: InlineDiffReviewBlock; summary: NonNullable<InlineDiffReviewBlock['render']>['summary'] }) {
  return (
    <div className="rounded-md border border-border/60 bg-background px-3 py-2">
      <div className="text-label leading-4 text-muted-foreground">
        Inline review active in editor:
        {' '}
        <span className="text-foreground">pending {summary.pending}</span>
        {' • '}
        <span className="text-foreground">accepted {summary.accepted}</span>
        {' • '}
        <span className="text-foreground">rejected {summary.rejected}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={review.acceptAll}>Accept all</Button>
        <Button type="button" variant="outline" destructive onClick={review.rejectAll}>Reject all</Button>
        <Button type="button" variant="outline" title="Takes the rejected ones away and accepts all that are left" onClick={review.acceptRest}>Accept the rest</Button>
        <Button type="button" onClick={review.finish}>Finish review</Button>
        <Button type="button" variant="outline" onClick={review.cancel}>Cancel and restore original</Button>
      </div>
    </div>
  )
}

export default function EditorAiPanelBlock({ text, onTextChange, assist, review, disabled, helperText, steward, related }: {
  text: string
  onTextChange: (next: string) => void
  assist: Assist
  review: InlineDiffReviewBlock
  disabled: boolean
  helperText?: string
  /** Null leaves that part out. */
  steward: Pick<StewardProps, 'filePath' | 'onApplySuggestion'> | null
  related: Pick<RelatedProps, 'sourceFilePath' | 'limit' | 'minChars' | 'onOpenPath' | 'onOpenPathInNewTab'> | null
}) {
  const {
    aiSelectionLoading,
    selectedProvider,
    selectedModel,
    assistRunningAction,
    assistError,
    assistResultPill,
    assistSuggestion,
    customPromptHistory,
    runAssistAction,
    applyAssistSuggestion,
    dismissAssistSuggestion,
  } = assist
  const [relatedThoughtsOpen, setRelatedThoughtsOpen] = useState(false)
  const [stewardRunning, setStewardRunning] = useState(false)
  /** The text now, for an answer that comes later; null once the panel is closed, when it no longer follows the typing. */
  const textNow = useRef<string | null>(null)
  useLayoutEffect(() => {
    textNow.current = text
    return () => { textNow.current = null }
  }, [text])

  return (
    <div className="space-y-3 border-b border-border/30 bg-muted/[0.08] px-5 py-4 sm:px-6">
      <ModelRow assist={assist} disabled={disabled} stewardRunning={steward !== null && stewardRunning} />

      {steward && (
        <>
          <div className="h-px bg-border/50" />
          <AiStewardPanelBlock
            filePath={steward.filePath}
            disabled={disabled}
            onApplySuggestion={steward.onApplySuggestion}
            onRunningChange={setStewardRunning}
          />
        </>
      )}

      {related && (
        <>
          <div className="h-px bg-border/50" />
          <div className="flex items-center justify-between gap-3">
            <div className="text-reading leading-5 font-medium text-foreground">
              AI suggested related thoughts
            </div>
            <Button type="button" variant="outline" onClick={() => setRelatedThoughtsOpen((prev) => !prev)}>
              {relatedThoughtsOpen ? 'Hide related thoughts' : 'Show related thoughts'}
            </Button>
          </div>
          <div className="text-label leading-4 text-muted-foreground">
            Notes that share words with what you are writing.
          </div>
          {relatedThoughtsOpen && (
            <RelatedThoughtsPanelBlock
              text={text}
              enabled
              disabled={disabled}
              showTitle={false}
              {...related}
            />
          )}
        </>
      )}

      <div className="h-px bg-border/50" />
      <AiAssistControlsBlock
        selectedProvider={selectedProvider}
        selectedModel={selectedModel}
        runningAction={assistRunningAction}
        loading={aiSelectionLoading}
        disabled={disabled || review.render !== null}
        onRun={(action) => { void runAssistAction(action, text) }}
        onRunCustomPrompt={(prompt) => {
          void (async () => {
            const result = await runAssistAction('custom', text, prompt)
            // Asked for in the person's own words, so it is put in at once, unless the text has changed: then it is shown.
            if (result && textNow.current === result.originalContent) applyAssistSuggestion(onTextChange)
          })()
        }}
        promptHistory={customPromptHistory}
        statusPill={assistResultPill}
        helperText={helperText}
        inlineReviewActionsSlot={review.render ? <ReviewActions review={review} summary={review.render.summary} /> : null}
      />

      {assistSuggestion && (
        <AiAssistReviewBlock
          suggestion={assistSuggestion}
          isOutdated={text !== assistSuggestion.originalContent}
          onStartInlineApply={(changed) => {
            dismissAssistSuggestion()
            review.start(assistSuggestion.originalContent, changed ?? assistSuggestion.suggestedContent)
          }}
          onApply={(nextContent) => { applyAssistSuggestion(onTextChange, nextContent) }}
          onDiscard={dismissAssistSuggestion}
        />
      )}

      {assistError && (
        <BannerBlock tone="bad" title={assistError} />
      )}
    </div>
  )
}
