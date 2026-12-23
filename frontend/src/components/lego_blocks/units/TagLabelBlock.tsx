import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { TONE_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/toneClassBlock'
import { cn } from '@/lib/utils'
import { tagColorStyleBlock, tagToneBlock } from '@/services/lego_blocks/units/tagBlock'

/**
 * A tag, the same everywhere: a small label in the tag's own colour (the one picked in Settings,
 * else one that is always the same for that word). With `onRemove` it is a chip with a cross.
 */
export default function TagLabelBlock({ tag, color, size = 'sm', onRemove, className }: {
  tag: string
  /** The colour picked for it in Settings, a hex. */
  color?: string | null
  size?: 'sm' | 'md'
  onRemove?: () => void
  className?: string
}) {
  const style = tagColorStyleBlock(tag, 'solid', color)
  if (onRemove) return <ChipBlock size="sm" onRemove={onRemove} className={cn(TONE_CLASS_BLOCK[tagToneBlock(tag)].label, className)} style={style}>{tag}</ChipBlock>
  return <ChipBadgeBlock tone={tagToneBlock(tag)} size={size} className={className} style={style}>{tag}</ChipBadgeBlock>
}
