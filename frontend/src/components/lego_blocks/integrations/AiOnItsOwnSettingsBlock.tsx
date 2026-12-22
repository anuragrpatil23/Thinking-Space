import { useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { InputBlock, NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import {
  resolveAiThinkingOverrideForScopeProviderBlock,
  setSelectedAiThinkingForScopeBlock,
  type AiSettingsScope,
} from '@/services/lego_blocks/integrations/aiSettingsBlock'
import { readDefaultProviderBlock, writeDefaultProviderBlock } from '@/services/lego_blocks/integrations/intelligence/providerRegistryBlock'
import { shortAiModelNameBlock } from '@/services/lego_blocks/units/aiModelNameBlock'
import type { ProviderId } from '@/services/lego_blocks/units/intelligence/modelProfileBlock'
import {
  AI_INPUT_BUDGET_DEFAULT_TOKENS,
  AI_INPUT_BUDGET_MAX_TOKENS,
  AI_INPUT_BUDGET_MIN_TOKENS,
  getAiActivityAiTitlesEnabled,
  getAiActivityRangeSummaryProvider,
  getAiInputBudgetTokens,
  setAiActivityAiTitlesEnabled,
  setAiActivityRangeSummaryProvider,
  setAiInputBudgetTokens,
  type AiActivityRangeSummaryProvider,
} from '@/services/lego_blocks/units/storageKeyBlock'
import type { DiagnosticsSnapshot } from '@/services/orchestrators/intelligenceOrch'
import { readFeedAiReaderBlock, subscribeFeedAiReaderBlock, writeFeedAiReaderBlock } from '@/services/lego_blocks/integrations/feedAiReaderSettingBlock'
import { feedAiReadAvailableOrch } from '@/services/orchestrators/rssAiReadOrch'

const BACKGROUND_NAMES: Record<ProviderId, string> = {
  'openai-compat': 'Local model',
  'claude-cli': 'Claude Code',
  anthropic: 'Claude API',
}

type ThinkingBlock = 'usual' | 'yes' | 'no'
const THINKING_VALUE: Record<ThinkingBlock, boolean | null> = { usual: null, yes: true, no: false }

/** Whether a local model thinks first, for one kind of work; "As usual" follows the page's own choice. */
export function AiThinkingRowBlock({ scope, label = 'Think first' }: { scope: AiSettingsScope; label?: string }) {
  const [value, setValue] = useState(() => resolveAiThinkingOverrideForScopeProviderBlock(scope, 'opensource-ai'))
  return (
    <SettingsRowBlock
      label={label}
      control={(
        <WorkspaceSegmentedBlock<ThinkingBlock>
          ariaLabel={label}
          options={[{ value: 'usual', label: 'As usual' }, { value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]}
          value={value === null ? 'usual' : value ? 'yes' : 'no'}
          onChange={(next) => {
            setSelectedAiThinkingForScopeBlock(scope, 'opensource-ai', THINKING_VALUE[next])
            setValue(THINKING_VALUE[next])
          }}
        />
      )}
    />
  )
}

// How much of a session a title or a day summary may read. More is slower, and on a local
// model it gets slower faster than it gets longer: docs/reference/blocks/intelligence.md.
const READS = [
  { value: '8000', label: 'Less' },
  { value: String(AI_INPUT_BUDGET_DEFAULT_TOKENS), label: 'Normal' },
  { value: '40000', label: 'More' },
]

function SessionReadRowBlock() {
  const [tokens, setTokens] = useState(() => getAiInputBudgetTokens())
  const [own, setOwn] = useState(() => !READS.some(option => option.value === String(getAiInputBudgetTokens())))
  const [draft, setDraft] = useState(String(tokens))
  const save = (next: number) => {
    if (Number.isFinite(next)) setAiInputBudgetTokens(next)
    const kept = getAiInputBudgetTokens()
    setTokens(kept)
    setDraft(String(kept))
  }
  return (
    <>
      <SettingsRowBlock
        label="How much of a session to read"
        description="More gives better titles, and takes longer."
        control={(
          <NativeSelectBlock
            value={own ? 'own' : String(tokens)}
            onChange={(event) => {
              setOwn(event.target.value === 'own')
              if (event.target.value !== 'own') save(Number(event.target.value))
            }}
            aria-label="How much of a session to read"
          >
            {READS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            <option value="own">My own number</option>
          </NativeSelectBlock>
        )}
      />
      {own && (
        <SettingsRowBlock
          label="Tokens"
          description={`${AI_INPUT_BUDGET_MIN_TOKENS.toLocaleString()} to ${AI_INPUT_BUDGET_MAX_TOKENS.toLocaleString()}. Normal is ${AI_INPUT_BUDGET_DEFAULT_TOKENS.toLocaleString()}.`}
          inline
          control={(
            <InputBlock
              type="number"
              value={draft}
              min={AI_INPUT_BUDGET_MIN_TOKENS}
              max={AI_INPUT_BUDGET_MAX_TOKENS}
              step={1000}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => save(draft.trim() ? Number(draft) : NaN)}
              onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
              aria-label="Tokens of a session to read"
              className="w-28"
            />
          )}
        />
      )}
    </>
  )
}

/** Settings ▸ AI ▸ On its own: what the app has an AI do without being asked, and with which one. */
export default function AiOnItsOwnSettingsBlock({ snapshot, localModel }: {
  snapshot: DiagnosticsSnapshot | null
  /** The local model as this page shows it, so both say the same. */
  localModel: { up: boolean | null; model: string | null }
}) {
  const [provider, setProvider] = useState<ProviderId>(() => readDefaultProviderBlock())
  const [titles, setTitles] = useState(() => getAiActivityAiTitlesEnabled())
  const [ranges, setRanges] = useState<AiActivityRangeSummaryProvider>(() => getAiActivityRangeSummaryProvider())
  const feed = useSyncExternalStore(subscribeFeedAiReaderBlock, () => readFeedAiReaderBlock().on)
  const [open, setOpen] = useState<'titles' | 'feed' | null>(null)

  // As resolveProviderBlock does: one that is not set up gives way to the first that is.
  const chosen = snapshot?.providers.find(p => p.id === provider)
  const standIn = chosen && !chosen.configured ? snapshot?.providers.find(p => p.configured) : undefined
  const used = standIn ?? chosen
  const local = (used?.id ?? provider) === 'openai-compat'
  const answers = chosen?.id === 'openai-compat' && localModel.up !== null
    ? { available: localModel.up, defaultModel: localModel.model }
    : chosen
  const state = !chosen
    ? 'Checking…'
    : standIn
      ? `Not set up. ${BACKGROUND_NAMES[standIn.id]} is used.`
      : !chosen.configured
        ? 'Not set up. Add it in Accounts.'
        : answers?.available
          ? (answers.defaultModel ? shortAiModelNameBlock(answers.defaultModel) : 'Ready')
          : 'Not answering'

  const setTitlesOn = (on: boolean) => {
    setAiActivityAiTitlesEnabled(on)
    setTitles(on)
  }

  return (
    <>
      <SettingsGroupBlock heading="On its own" footnote="Turning session titles on or off reaches all your devices.">
        <SettingsRowBlock
          label="AI for its own work"
          description={state}
          inline
          control={(
            <NativeSelectBlock
              value={provider}
              onChange={(event) => {
                const id = event.target.value as ProviderId
                writeDefaultProviderBlock(id)
                setProvider(id)
              }}
              aria-label="AI for its own work"
            >
              {(Object.keys(BACKGROUND_NAMES) as ProviderId[]).map(id => <option key={id} value={id}>{BACKGROUND_NAMES[id]}</option>)}
            </NativeSelectBlock>
          )}
        />
        <SettingsOpenRowBlock
          label="Session titles and day summaries"
          description={titles ? undefined : 'Off: named by their topics.'}
          control={<Switch checked={titles} onCheckedChange={setTitlesOn} aria-label="Session titles and day summaries" />}
          onOpen={() => setOpen('titles')}
        />
        <SettingsRowBlock
          label="Week and month summaries"
          description={ranges === 'off' ? 'Off: a list of the sessions, longest first.' : ranges === 'local' ? 'Best for short stretches. Long ones may come out as a list.' : 'Handles any length, on your Claude plan.'}
          inline
          control={(
            <NativeSelectBlock
              value={ranges}
              onChange={(event) => {
                const next = event.target.value as AiActivityRangeSummaryProvider
                setAiActivityRangeSummaryProvider(next)
                setRanges(next)
              }}
              aria-label="Week and month summaries"
            >
              <option value="off">Off</option>
              <option value="local">Local model</option>
              <option value="claude-cli">Claude Code</option>
            </NativeSelectBlock>
          )}
        />
        {feedAiReadAvailableOrch() && (
          <SettingsOpenRowBlock
            label="Article points and story cards"
            description="While the Feed is open."
            control={<Switch checked={feed} onCheckedChange={(on) => writeFeedAiReaderBlock({ on })} aria-label="Article points and story cards" />}
            onOpen={() => setOpen('feed')}
          />
        )}
      </SettingsGroupBlock>

      {open && (
        <DialogBlock
          title={open === 'titles' ? 'Session titles and day summaries' : 'Article points and story cards'}
          description={open === 'titles'
            ? 'A title for each session, and a line or two for each day. Turned off, the ones already written stay.'
            : 'The main points of each new article, and a card for each story. Turned off, the ones already written stay.'}
          width={480}
          onClose={() => setOpen(null)}
          footer={<Button type="button" size="sm" onClick={() => setOpen(null)}>Done</Button>}
        >
          <div className="divide-y divide-border/60 overflow-hidden rounded-panel border border-border/60">
            <SettingsRowBlock
              as="label"
              label="On"
              control={open === 'titles'
                ? <Switch checked={titles} onCheckedChange={setTitlesOn} aria-label="On" />
                : <Switch checked={feed} onCheckedChange={(on) => writeFeedAiReaderBlock({ on })} aria-label="On" />}
            />
            {local && <AiThinkingRowBlock key={open} scope={open === 'titles' ? 'ai_activity' : 'feed'} />}
            {open === 'titles' && <SessionReadRowBlock />}
          </div>
        </DialogBlock>
      )}
    </>
  )
}
