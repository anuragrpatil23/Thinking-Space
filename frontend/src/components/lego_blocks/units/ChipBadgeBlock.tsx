// The one label that only says something: a state, a kind, a tag, a count. Fully round and never
// pressed; what is pressed is ChipBlock, with a button's corner (docs/contracts/UI-STYLES.md, "Labels and chips").

import type { CSSProperties, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { TONE_CLASS_BLOCK, type ToneBlock } from '@/components/lego_blocks/units/ui/toneClassBlock'
import { chipColorClassBlock, type ChipColorBlock } from '@/services/lego_blocks/units/chipColorBlock'

export type { ChipColorBlock }

/** What a label means. A state takes one of these five; the category colours are for a kind or a tag. */
export type LabelToneBlock = 'neutral' | 'info' | 'good' | 'warning' | 'bad' | ToneBlock

const STATE_TONE: Record<'neutral' | 'info' | 'good' | 'warning' | 'bad', { fill: string; dot: string }> = {
  neutral: { fill: 'bg-muted-foreground/10 text-foreground/80', dot: 'bg-muted-foreground' },
  info: { fill: 'bg-info-vivid/15 text-info-strong', dot: 'bg-info-vivid' },
  good: { fill: 'bg-success-vivid/15 text-success-strong', dot: 'bg-success-vivid' },
  warning: { fill: 'bg-warning-vivid/15 text-warning-strong', dot: 'bg-warning-vivid' },
  bad: { fill: 'bg-destructive-vivid/15 text-destructive-strong', dot: 'bg-destructive-vivid' },
}

const isStateTone = (tone: LabelToneBlock): tone is keyof typeof STATE_TONE => tone in STATE_TONE

function toneLook(tone: LabelToneBlock): { fill: string; dot: string } {
  if (isStateTone(tone)) return STATE_TONE[tone]
  const { wash, strong, dot } = TONE_CLASS_BLOCK[tone]
  return { fill: `${wash} ${strong}`, dot }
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
      className={cn('inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full font-medium tabular-nums', SIZE[size], look.fill, className)}
      style={style}
      title={title}
    >
      {dot && <span aria-hidden className={cn('h-1.5 w-1.5 shrink-0 rounded-full', look.dot)} />}
      {Icon && <Icon aria-hidden className="h-3 w-3 shrink-0" />}
      <span className="min-w-0 truncate">{children}</span>
    </span>
  )
}
