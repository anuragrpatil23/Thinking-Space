// The one label that only says something: a state, a kind, a tag, a count. A small square corner and never
// pressed: round ends are for what is pressed (ChipBlock, buttons) (docs/contracts/UI-STYLES.md, "Labels and chips").

import type { CSSProperties, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { TONE_CLASS_BLOCK, type ToneBlock } from '@/components/lego_blocks/units/ui/toneClassBlock'
import { chipColorClassBlock, type ChipColorBlock } from '@/services/lego_blocks/units/chipColorBlock'

export type { ChipColorBlock }

/** What a label means. A state takes one of these five; the category colours are for a kind or a tag. `warning` is the older word for `warn`. */
export type LabelToneBlock = 'neutral' | 'info' | 'good' | 'warn' | 'bad' | 'warning' | ToneBlock

const WARN_LOOK = { fill: 'ltm-tint ltm-tint-warning text-warning-strong', dot: 'bg-warning-vivid' }

const STATE_TONE: Record<'neutral' | 'info' | 'good' | 'warn' | 'bad' | 'warning', { fill: string; dot: string }> = {
  neutral: { fill: 'ltm-tint ltm-tint-neutral text-foreground/80', dot: 'bg-muted-foreground' },
  info: { fill: 'ltm-tint ltm-tint-info text-info-strong', dot: 'bg-info-vivid' },
  good: { fill: 'ltm-tint ltm-tint-good text-success-strong', dot: 'bg-success-vivid' },
  warn: WARN_LOOK,
  warning: WARN_LOOK,
  bad: { fill: 'ltm-tint ltm-tint-bad text-destructive-strong', dot: 'bg-destructive-vivid' },
}

const isStateTone = (tone: LabelToneBlock): tone is keyof typeof STATE_TONE => tone in STATE_TONE

function toneLook(tone: LabelToneBlock): { fill: string; dot: string } {
  if (isStateTone(tone)) return STATE_TONE[tone]
  const { label, dot } = TONE_CLASS_BLOCK[tone]
  return { fill: label, dot }
}

const SIZE = {
  sm: 'h-[18px] gap-1 px-1.5 text-micro',
  md: 'h-[22px] gap-1 px-2 text-caption',
}

interface ChipBadgeBlockProps {
  /** What it means. The words say it too: a label is never told by its colour alone. */
  tone?: LabelToneBlock
  /** `md` (22px) beside text and headings; `sm` (18px) inside a dense row or a table. */
  size?: 'sm' | 'md'
  icon?: LucideIcon
  /** A dot before the words, for a state that goes on ("Running"). */
  dot?: boolean
  /** The older way to colour one, by hue and not by meaning. New code gives `tone`. */
  color?: ChipColorBlock
  children: ReactNode
  className?: string
  /** For a tag in a colour the person picked. */
  style?: CSSProperties
  title?: string
}

export default function ChipBadgeBlock({ tone, size = 'md', icon: Icon, dot = false, color = 'zinc', children, className, style, title }: ChipBadgeBlockProps) {
  if (!tone) {
    return (
      <span
        className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-micro font-medium capitalize', chipColorClassBlock(color), className)}
        title={title}
      >
        {children}
      </span>
    )
  }
  const look = toneLook(tone)
  return (
    <span
      className={cn('inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-label font-medium tabular-nums', SIZE[size], look.fill, className)}
      style={style}
      title={title}
    >
      {dot && <span aria-hidden className={cn('h-1.5 w-1.5 shrink-0 rounded-full', look.dot)} />}
      {Icon && <Icon aria-hidden className="h-3 w-3 shrink-0" />}
      <span className="min-w-0 truncate">{children}</span>
    </span>
  )
}
