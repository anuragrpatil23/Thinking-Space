import { cn } from '@/lib/utils'
import type { GenerationSource } from '@/services/lego_blocks/units/intelligence/modelProfileBlock'

// Tiny "who generated this" marker. Shares the colour language with the range-
// summary provider badge (claude → orange, local → emerald, rule-based →
// muted) so the whole AI-Activity surface reads consistently. Legacy records
// with no recorded source ('') render nothing — better a missing chip than a
// misleading one.
function descriptor(
  generator: GenerationSource | '',
): { label: string; className: string } | null {
  switch (generator) {
    case 'claude':
      return { label: 'Claude', className: 'text-tone-orange' }
    case 'local':
      return { label: 'Local', className: 'text-success' }
    case 'rule-based':
      return { label: 'Rules based', className: 'text-muted-foreground' }
    default:
      return null
  }
}

interface Props {
  generator: GenerationSource | ''
  className?: string
}

/** Small source label (e.g. the generator behind a chain digest).
 *  Returns null when the source is unknown so callers can render it inline
 *  without guarding. */
export default function AiActivitySourceChipBlock({ generator, className }: Props) {
  const d = descriptor(generator)
  if (!d) return null
  return (
    <span
      className={cn('text-micro', d.className, className)}
      title={`Generated via ${d.label}`}
    >
      {d.label}
    </span>
  )
}
