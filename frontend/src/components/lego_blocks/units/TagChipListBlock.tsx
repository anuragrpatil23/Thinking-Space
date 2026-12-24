import type { TagColorVariantBlock } from '@/services/lego_blocks/units/tagBlock'
import { cn } from '@/lib/utils'
import TagLabelBlock from '@/components/lego_blocks/units/TagLabelBlock'

interface TagChipListBlockProps {
  tags: string[]
  /** No longer changes anything: a tag looks the same everywhere. */
  variant?: TagColorVariantBlock
  getTagColor?: (tag: string) => string | undefined
  className?: string
  chipClassName?: string
  emptyMessage?: string
  emptyClassName?: string
  overflowCount?: number
  overflowChipClassName?: string
  keyPrefix?: string
}

export default function TagChipListBlock({
  tags,
  getTagColor,
  className,
  chipClassName,
  emptyMessage,
  emptyClassName,
  overflowCount = 0,
  overflowChipClassName,
  keyPrefix = 'tag-chip',
}: TagChipListBlockProps) {
  if (tags.length === 0) {
    return emptyMessage ? (
      <span className={cn('text-label leading-4 text-muted-foreground', emptyClassName)}>{emptyMessage}</span>
    ) : null
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-1', className)}>
      {tags.map(tag => (
        <TagLabelBlock key={`${keyPrefix}-${tag}`} tag={tag} color={getTagColor?.(tag)} className={chipClassName} />
      ))}
      {overflowCount > 0 && (
        <span className={cn('text-caption tabular-nums text-muted-foreground', overflowChipClassName)}>+{overflowCount}</span>
      )}
    </div>
  )
}
