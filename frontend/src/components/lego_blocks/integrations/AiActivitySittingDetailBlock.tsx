import { Maximize2, Pencil, RefreshCw, Share2 } from 'lucide-react'
import { useChainDigestBlock } from '@/components/lego_blocks/hooks/units/useChainDigestBlock'
import {
  chainAgentNameBlock,
  chainCostUsdBlock,
  chainModelBlock,
  chainSpawnedByBlock,
  isReadingSessionEditableBlock,
} from '@/components/lego_blocks/units/aiActivityChainTextBlock'
import AiActivitySourceChipBlock from '@/components/lego_blocks/units/AiActivitySourceChipBlock'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import LightMarkdownTextBlock from '@/components/lego_blocks/units/LightMarkdownTextBlock'
import ThinkingOrbBlock from '@/components/lego_blocks/units/ThinkingOrbBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'
import { sittingsTitleBlock, sittingWordsBlock } from '@/services/lego_blocks/units/aiActivitySittingCountBlock'
import { heavyWorkBlockedLabelBlock } from '@/services/lego_blocks/integrations/powerStateBlock'
import { isManualSource, isReadingSource, isTalkBlock, type ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { formatLimitShareBlock, sumLimitSharesBlock, type SessionLimitShareBlock } from '@/services/lego_blocks/units/aiLimitShareBlock'
import { AT_LIST_PRICES_TITLE_BLOCK, formatTokens, formatUsd, sumTokens } from '@/services/lego_blocks/units/aiPriceTableBlock'
import { sessionIdOf } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'

/** What a press on a sitting's row opens below it: what it was about, what it used, and what can be done with it. */
export default function AiActivitySittingDetailBlock({ chain, limitShares, canPeek, canEditManual, isOpeningManual, onTranscript, onPeek, onNear, onEditManual, onEditReading }: {
  chain: ActivityChain
  /** By session, how much of the plan's limits it used; a session never measured is not in it. */
  limitShares: ReadonlyMap<string, SessionLimitShareBlock>
  canPeek: boolean
  canEditManual: boolean
  isOpeningManual: boolean
  onTranscript: (chain: ActivityChain) => void
  onPeek: (chain: ActivityChain) => void
  /** The pointer is over the button that opens the graph. */
  onNear: () => void
  onEditManual: (chain: ActivityChain) => void
  onEditReading: (chain: ActivityChain) => void
}) {
  const isReconstructed = chain.sessions.every(s => s.reconstructed)
  // A row holds all work on a project in turn: a document read first says nothing of the talk after it.
  const isTalk = chain.sessions.some(s => isTalkBlock(s) && !s.reconstructed)
  const canEditReading = chain.sessions.some(s => isReadingSessionEditableBlock(s.source))
  const isManual = isManualSource(chain.source)
  return (
    <>
      <Topic chain={chain} />
      <Usage chain={chain} limitShares={limitShares} isReconstructed={isReconstructed} />
            {(canPeek || isTalk || isManual) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {isTalk && (
                <Button
                  type="button" variant="outline" size="sm"
                  onClick={e => { e.stopPropagation(); onTranscript(chain) }}
                >
                  <Maximize2 />
                  Show entire chain
                </Button>
                )}
                {isManual && canEditManual && (
                <Button
                  type="button" variant="outline" size="sm" busy={isOpeningManual}
                  onClick={e => { e.stopPropagation(); onEditManual(chain) }}
                  title="Edit or delete this logged session"
                >
                  <Pencil />
                  Edit session
                </Button>
                )}
                {canPeek && !isManual && (
                <Button
                  type="button" variant="outline" size="sm"
                  onClick={e => { e.stopPropagation(); onPeek(chain) }}
                  onMouseEnter={onNear}
                  title="Show this session's files in the graph"
                >
                  <Share2 />
                  Show in graph
                </Button>
                )}
              </div>
              )}
              {canEditReading && (
              <div className="pt-1">
                <Button
                  type="button" variant="outline" size="sm"
                  onClick={e => { e.stopPropagation(); onEditReading(chain) }}
                  title="Adjust this session's start, end, or pages. Other nearby records of the same document will be absorbed."
                >
                  <Pencil />
                  Edit session
                </Button>
              </div>
              )}
    </>
  )
}

/** What each kind of attention measured by the app says of itself. */
const READING_WORDS: Partial<Record<ActivityChain['source'], string>> = {
  memorized: 'Memorization session — recorded from the notebook timer; duration is real, there’s no transcript.',
  'reading-draw': 'Drawing session (Excalidraw) — measured attention on the canvas; duration is real, there’s no transcript.',
  'working-app': 'Working in the app (a gap, Drops, a company) — measured attention on that page; duration is real, there’s no transcript.',
  'reading-pdf': 'Reading session (PDF) — measured attention, recorded per page; duration is real, there’s no transcript.',
  'reading-epub': 'Reading session (EPUB) — measured attention on the book, with how far through it you got; duration is real, there’s no transcript.',
}
const READING_MARKDOWN_WORDS = 'Reading session (Markdown) — measured attention on the document; duration is real, there’s no transcript.'

/** Why a sitting has no tokens to show. */
function noUsageWords(chain: ActivityChain): string {
  const { source } = chain
  if (source === 'chatgpt' || source === 'grok') return `Web chat (${source}) — providers don't expose token usage in exports.`
  if (isManualSource(source)) return `${chain.topic && chain.topic !== chain.project ? `${chain.topic} — ` : ''}a session you logged by hand.`
  if (isReadingSource(source)) return READING_WORDS[source] ?? READING_MARKDOWN_WORDS
  // Only that: the replies may have fallen outside the sitting, or none were
  // logged. A number that is missing does not say where the row came from.
  if (source === 'claude-code' || source === 'codex') return "No token usage recorded in this sitting's window."
  return 'No token data: this was read from the notes in your folder only.'
}

/** Tokens, their cost at list prices and the share of the plan's limits; or why there are none. */
function Usage({ chain, limitShares, isReconstructed }: {
  chain: ActivityChain
  limitShares: ReadonlyMap<string, SessionLimitShareBlock>
  isReconstructed: boolean
}) {
  const chainTokens = sumTokens(chain.sessions.map(s => s.tokens))
  if (chainTokens.input + chainTokens.output + chainTokens.cacheRead + chainTokens.cacheCreation === 0) {
    return (
      <span className="text-muted-foreground">
        {isReconstructed ? (
          <>
            Reconstructed from <code>~/.claude/history.jsonl</code> — the original
            transcript was deleted by Claude Code's 30-day cleanup. Prompt counts
            and times are real; tokens, cost, and assistant turns are unrecoverable.
          </>
        ) : noUsageWords(chain)}
      </span>
    )
  }
  const costUsd = chainCostUsdBlock(chain)
  const modelLabel = chainModelBlock(chain)
  // Null when no session was measured: a sitting from before the capture shows nothing, not 0%.
  const limitShare = sumLimitSharesBlock(chain.sessions.map(s => limitShares.get(sessionIdOf(s))))
  const limitShareLabel = limitShare ? formatLimitShareBlock(limitShare) : null
  const agentName = chainAgentNameBlock(chain)
  const spawnedBy = chainSpawnedByBlock(chain)
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
      <span>
        <strong className="tabular-nums text-foreground/80">
          {formatTokens(chainTokens.input + chainTokens.cacheRead + chainTokens.cacheCreation)}
        </strong>{' '}
        input
        <span className="ml-1 text-muted-foreground">
          (<span title="Fresh input tokens: read for the first time.">{formatTokens(chainTokens.input)} new</span> ·{' '}
          <span title="Cache reads: the conversation so far, read again at a small part of the price.">{formatTokens(chainTokens.cacheRead)} reused</span> ·{' '}
          <span title="Cache writes: kept, to be reused in the next message.">{formatTokens(chainTokens.cacheCreation)} kept</span>)
        </span>
      </span>
      <span>
        <strong className="tabular-nums text-foreground/80">
          {formatTokens(chainTokens.output)}
        </strong>{' '}
        output
      </span>
      <span
        title={AT_LIST_PRICES_TITLE_BLOCK}
      >
        {costUsd === null ? (
          <strong className="text-muted-foreground">unpriced</strong>
        ) : (
          <>
            about{' '}
            <strong className="tabular-nums text-foreground/80">
              {formatUsd(costUsd)}
            </strong>{' '}
            at list prices
          </>
        )}
      </span>
      {limitShare && limitShareLabel && (
        <span
          title={
            limitShare.approx
              ? 'Share of your plan limits this sitting used. Measured from how far the meters moved while it ran; marked ≈ because another session was spending at the same time (or part of the movement came from outside these logs), so that part was divided by spend.'
              : 'Share of your plan limits this sitting used, measured from how far the meters moved while it ran. Meters are whole percentages, so this is accurate to about a point per limit window.'
          }
        >
          {limitShare.approx ? '≈ ' : ''}
          <strong className="tabular-nums text-foreground/80">
            {limitShareLabel.session}
          </strong>
          {' · '}
          <strong className="tabular-nums text-foreground/80">
            {limitShareLabel.weekly}
          </strong>
        </span>
      )}
      {modelLabel && (
        <ChipBadgeBlock tone="neutral" size="sm">{modelLabel}</ChipBadgeBlock>
      )}
      <span className="text-muted-foreground">
        · <span title={sittingsTitleBlock(chain.sessions)}>{sittingWordsBlock(chain.sessions)}</span>
      </span>
      {/* The session's own name, for anyone's rows; the
          table itself shows it only on agent rows. */}
      {agentName && (
        <span className="text-muted-foreground">
          · {chain.actor === 'agent' ? 'agent' : 'session'}{' '}
          <span className="text-foreground/70">{agentName}</span>
          {spawnedBy && <> · spawned by <span className="text-foreground/70">{spawnedBy}</span></>}
        </span>
      )}
    </div>
  )
}

/** The title and summary a model wrote, how fresh they are, and the first message below them. */
function Topic({ chain }: { chain: ActivityChain }) {
  const { title, summary, isAi, loading, generator, blocked, stale, refresh } =
    useChainDigestBlock(chain)
  const seen = new Set<string>([chain.topic])
  const extras =
    chain.sessions.length > 1
      ? chain.sessions
          .map(s => s.topic)
          .filter(t => t && !seen.has(t) && (seen.add(t), true))
      : []
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <span className="text-caption text-muted-foreground">
          Topic
        </span>
        <AiActivitySourceChipBlock generator={generator} />
        {/* While the model runs, the stale title and summary below stay on
            screen — `useChainDigestBlock` seeds from the previous value and
            only swaps on resolve. Without a mark you cannot tell whether what
            you are reading is the old answer or the new one, and a
            regeneration that lands on a similar title looks like nothing
            happened. The orb plus the dimming below say "this is being
            replaced"; the button's own spinner only says "your click
            registered". */}
        {loading && (
          <ThinkingOrbBlock
            state="composing"
            label="Regenerating this summary"
          />
        )}
        {/* Power gate. Automatic generation refuses to spend 400–600s of GPU
            on battery or under Low Power Mode; the button beside this label
            overrides it, because a person asking is not a background loop
            deciding. Without the label the rule-based title just looks like a
            bad summary. */}
        {blocked && !loading && (
          <span className="text-micro text-muted-foreground">
            {heavyWorkBlockedLabelBlock(blocked)}
          </span>
        )}
        {/* STALE. The stored summary no longer matches the sitting it describes
            — messages were re-counted, or the window's bounds moved under it.
            We serve it regardless, because an automatic run may never replace a
            digest (see `ensureSessionDigestOrch`), which makes this badge the
            only thing standing between the user and a summary that quietly
            describes a different span of work than the row above it.

            Not shown while loading: during a regeneration the old text is still
            on screen and genuinely is stale, but saying so next to a spinner
            reads as a problem rather than as the thing being fixed. */}
        {stale && !loading && (
          <ChipBadgeBlock
            tone="warn"
            size="sm"
            title="This summary was written for an earlier shape of the sitting — its message count or time bounds have since changed. It is kept rather than rebuilt automatically, because regenerating costs a model call. Click regenerate to bring it up to date."
          >
            Out of date
          </ChipBadgeBlock>
        )}
        <Button
          type="button" variant="outline" size="sm"
          className="ml-auto"
          onClick={e => { e.stopPropagation(); refresh() }}
          busy={loading}
          title={
            blocked
              ? 'Generate this title now — overrides the battery / Low Power Mode pause'
              : 'Regenerate this title with the currently-selected provider (bypasses reuse — forces a re-run even if a higher-tier version is cached)'
          }
        >
          <RefreshCw />
          Regenerate
        </Button>
      </div>
      {/* The chain's own title, set apart from the body it heads. At the same
          weight and size as the summary it read as the summary's first
          sentence — which is exactly what it is not: it names the whole chain,
          while the body below is one section per session. */}
      <div
        className={cn(
          'whitespace-pre-wrap pb-0.5 text-body font-semibold leading-snug text-foreground transition-opacity',
          // Dimmed, not hidden: the old summary is still the best answer
          // available until the new one lands, and blanking it would trade one
          // ambiguity for a worse one (an empty block reads as "no summary").
          loading && 'opacity-40',
        )}
        style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
      >
        {title}
      </div>
      {summary && (
        <LightMarkdownTextBlock
          text={summary}
          className={cn(
            'border-t border-border/40 pt-1.5 text-caption leading-relaxed text-foreground/70 transition-opacity',
            loading && 'opacity-40',
          )}
        />
      )}
      {isAi && (
        <div
          className="whitespace-pre-wrap pl-3 text-micro text-muted-foreground"
          style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
        >
          opened with: {chain.topic}
        </div>
      )}
      {extras.length > 0 && (
        <ul className="mt-1 space-y-0.5 pl-3 text-muted-foreground">
          {extras.map((t, i) => (
            <li
              key={i}
              className="whitespace-pre-wrap"
              style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
            >
              · {t}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
