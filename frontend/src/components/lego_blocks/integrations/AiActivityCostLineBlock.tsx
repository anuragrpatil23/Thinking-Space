import { useMemo } from 'react'
import { useSessionLimitSharesBlock } from '@/components/lego_blocks/hooks/units/useSessionLimitSharesBlock'
import { costLineBlock } from '@/components/lego_blocks/units/aiActivityCostLineBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'

/** Under the title of AI activity: what the days on show cost. */
export default function AiActivityCostLineBlock({ label, chains, dayCount, isBoth }: {
  /** The days, in words. */
  label: string
  chains: ActivityChain[]
  dayCount: number
  isBoth: boolean
}) {
  const limitShares = useSessionLimitSharesBlock(chains)
  const parts = useMemo(() => costLineBlock({ chains, limitShares, dayCount, isBoth }), [chains, limitShares, dayCount, isBoth])
  if (parts.length === 0) return null
  return (
    <p className="mt-2 text-body tabular-nums text-foreground/85">
      <span className="text-muted-foreground">{label}: </span>
      {parts.map(({ text, title }, index) => <span key={text} title={title}>{index > 0 && ' · '}{text}</span>)}
    </p>
  )
}
