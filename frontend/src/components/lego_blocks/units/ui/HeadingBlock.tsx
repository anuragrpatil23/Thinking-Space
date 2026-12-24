import type { ReactNode } from 'react'
import { usePageBarHeadingBlock } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
import { cn } from '@/lib/utils'

/** The four headings a page can have (docs/contracts/UI-STYLES.md, "Type: four levels"), each with its own space:
 *  more above than below, so a heading belongs to what follows it. The first thing in its place has none above. */
const LEVEL_BLOCK = {
  page: { tag: 'h1', row: 'mb-4', words: 'text-page font-bold leading-tight tracking-tight text-foreground' },
  section: { tag: 'h2', row: 'mb-2 mt-6 min-h-[24px] first:mt-0', words: 'text-title font-semibold tracking-tight text-foreground' },
  group: { tag: 'h3', row: 'mb-1.5 mt-4 min-h-[24px] first:mt-0', words: 'text-body font-semibold text-foreground' },
  label: { tag: 'h4', row: 'mb-1 mt-3 first:mt-0', words: 'text-label font-medium text-muted-foreground' },
} as const

export type HeadingLevelBlock = keyof typeof LEVEL_BLOCK

export function HeadingBlock({ level, children, trailing, size, className }: {
  /** `page` once, at the top; `section` a part of the page; `group` a part inside a dense page or a card; `label` the small words over a few rows. */
  level: HeadingLevelBlock
  children: ReactNode
  /** On its line, at the end: a switch, a count, a quiet link. */
  trailing?: ReactNode
  /** `large` is iOS's large title, for a page of its own on a phone. */
  size?: 'large'
  className?: string
}) {
  const { tag: Tag, row, words } = LEVEL_BLOCK[level]
  const inBar = usePageBarHeadingBlock<HTMLHeadingElement>(level === 'page' ? 'title' : level === 'section' ? 'section' : null)
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-2', row, className)}>
      <Tag ref={inBar} className={cn('min-w-0', words, size === 'large' && 'text-4xl leading-[1.15] tracking-[-0.02em]')}>{children}</Tag>
      {trailing}
    </div>
  )
}
