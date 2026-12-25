import { ChevronDown } from 'lucide-react'
import type { DayTokensBlock } from '@/components/lego_blocks/units/aiActivityChainTextBlock'
import { AT_LIST_PRICES_TITLE_BLOCK, formatTokens, formatUsd } from '@/services/lego_blocks/units/aiPriceTableBlock'

/** Under a day's table: what its AI work took. `folded`, on a phone, says only the amount, and the rest when it is opened. */
export default function AiActivityDayTokensBlock({ totals, chainCount, folded }: { totals: DayTokensBlock; chainCount: number; folded: boolean }) {
  if (totals.chainsWithTokens === 0) return null
  const parts = (
    <div className="flex flex-wrap items-baseline justify-end gap-3 px-1 text-caption text-muted-foreground">
      <span title="Fresh tokens: read or written for the first time, at the full price.">
        <strong className="tabular-nums text-foreground/80">
          {formatTokens(totals.totalFreshTokens)}
        </strong>{' '}
        new tokens
      </span>
      <span
        className="text-muted-foreground"
        title="Cached tokens: the conversation so far, kept and read again at a small part of the price."
      >
        +{formatTokens(totals.totalCachedTokens)} reused
      </span>
      <span
        title={AT_LIST_PRICES_TITLE_BLOCK}
      >
        about <strong className="tabular-nums text-foreground/80">{formatUsd(totals.totalCostUsd)}</strong>{' '}
        at list prices
      </span>
      {totals.chainsWithTokens < chainCount && (
        <span className="text-muted-foreground">
          (across {totals.chainsWithTokens} of {chainCount} pieces of work)
        </span>
      )}
      {totals.unpricedSessions > 0 && (
        <span
          className="text-muted-foreground"
          title="No published rate for these models, so their tokens are counted but their cost is not. The total is a floor."
        >
          ({totals.unpricedSessions} unpriced)
        </span>
      )}
    </div>
  )
  if (!folded) return parts
  return (
    <details className="px-1 text-label text-muted-foreground">
      <summary className="flex min-h-11 cursor-default items-center justify-end">AI use this day: about {formatUsd(totals.totalCostUsd)} at list prices<ChevronDown className="ml-1 h-3.5 w-3.5" aria-hidden /></summary>
      {parts}
    </details>
  )
}
