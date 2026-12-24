import { ChevronDown } from 'lucide-react'
import { COST_BASIS_LABEL, formatTokens, formatUsd } from '@/services/lego_blocks/units/aiPriceTableBlock'

interface DayTokensBlock {
  totalCostUsd: number
  totalFreshTokens: number
  totalCachedTokens: number
  chainsWithTokens: number
  unpricedSessions: number
}

/** Under a day's table: what its AI work took. `folded`, on a phone, says only the amount, and the rest when it is opened. */
export default function AiActivityDayTokensBlock({ totals, chainCount, folded }: { totals: DayTokensBlock; chainCount: number; folded: boolean }) {
  if (totals.chainsWithTokens === 0) return null
  const parts = (
    <div className="flex flex-wrap items-baseline justify-end gap-3 px-1 text-caption text-muted-foreground">
      <span title="Fresh input + output tokens — the real work, billed at full rate.">
        <strong className="tabular-nums text-foreground/80">
          {formatTokens(totals.totalFreshTokens)}
        </strong>{' '}
        fresh
      </span>
      <span
        className="text-muted-foreground/70"
        title="Cache reads + cache writes — high volume, low cost."
      >
        +{formatTokens(totals.totalCachedTokens)} cached
      </span>
      <span
        title={`${COST_BASIS_LABEL} — what these tokens would have cost at public API rates. Subscription plans meter against usage limits instead, so this is not an amount charged.`}
      >
        ~<strong className="tabular-nums text-foreground/80">{formatUsd(totals.totalCostUsd)}</strong>{' '}
        at list
      </span>
      {totals.chainsWithTokens < chainCount && (
        <span className="text-muted-foreground/60">
          (across {totals.chainsWithTokens} of {chainCount} chains)
        </span>
      )}
      {totals.unpricedSessions > 0 && (
        <span
          className="text-muted-foreground/60"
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
      <summary className="flex min-h-11 cursor-default items-center justify-end">AI use this day: about {formatUsd(totals.totalCostUsd)} at public prices<ChevronDown className="ml-1 h-3.5 w-3.5" aria-hidden /></summary>
      {parts}
    </details>
  )
}
