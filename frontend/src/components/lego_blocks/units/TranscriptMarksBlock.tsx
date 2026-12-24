import { formatTokens, formatUsd } from '@/services/lego_blocks/units/aiPriceTableBlock'
import { usageCostBlock } from '@/services/lego_blocks/units/transcriptUsageCostBlock'
import type { TranscriptUsageBlock } from '@/services/lego_blocks/units/parseTranscriptEventsBlock'
import { cn } from '@/lib/utils'

/** What a turn cost, or its tokens when the model has no price. */
export function UsageLabel({ usage, className }: { usage: TranscriptUsageBlock | undefined; className?: string }) {
  const { usd, tokens, partial } = usageCostBlock(usage)
  if (!tokens) return null
  return (
    <span
      className={cn('shrink-0 tabular-nums text-muted-foreground/60', className)}
      title={`${tokens.toLocaleString()} tokens${partial ? ' · some models unpriced' : ''} · list-price equivalent`}
    >
      {usd !== null ? `${formatUsd(usd)}${partial ? '+' : ''}` : `${formatTokens(tokens)} tok`}
    </span>
  )
}

/** The dot a reply or a tool starts with. */
export function Dot({ tone = 'text' }: { tone?: 'text' | 'ok' | 'error' | 'muted' | 'agent' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'w-4 shrink-0 select-none',
        tone === 'text' && 'text-foreground/80',
        tone === 'ok' && 'text-success/80',
        tone === 'error' && 'text-destructive/80',
        tone === 'muted' && 'text-muted-foreground/50',
        tone === 'agent' && 'text-tone-violet-vivid/80',
      )}
    >
      ⏺
    </span>
  )
}
