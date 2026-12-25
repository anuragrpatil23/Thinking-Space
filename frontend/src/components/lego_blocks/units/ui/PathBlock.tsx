import { Fragment, type ComponentType, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { TextLinkBlock } from './TextLinkBlock'

export interface PathStepBlock {
  key: string | number
  label: string
  icon?: ComponentType<{ className?: string }>
  /** Go there. The step you are on has none. */
  onOpen?: () => void
  /** Keep its whole name when the path is too long for its place; the others are cut first. */
  keep?: boolean
  /** Quiet, after the name: a number. */
  detail?: ReactNode
}

/**
 * The way from the top down to what is on screen ("Garden › Beds › Roses"),
 * each step a way back up. `size="title"` stands in place of a page's title;
 * `label` is the small one, over a title or in a panel's head.
 */
export function PathBlock({ steps, size = 'label', className }: { steps: PathStepBlock[]; size?: 'label' | 'title'; className?: string }) {
  const large = size === 'title'
  return (
    <nav aria-label="Where this is" className={cn('flex min-w-0 items-center gap-1 overflow-hidden [@media(pointer:coarse)]:-my-3.5 [@media(pointer:coarse)]:py-3.5', large ? 'text-title' : 'text-label text-muted-foreground', className)}>
      {steps.map(({ key, label, icon: Icon, onOpen, keep, detail }, index) => {
        const room = keep ? 'shrink-0' : onOpen ? 'min-w-8 shrink-[999]' : 'min-w-8 shrink'
        return (
          <Fragment key={key}>
            {index > 0 && <ChevronRight aria-hidden className={cn('shrink-0 text-muted-foreground', large ? 'h-3.5 w-3.5' : 'h-3 w-3')} />}
            {Icon && <Icon aria-hidden className={cn('shrink-0 text-muted-foreground', large ? 'h-4 w-4' : 'h-3 w-3')} />}
            {onOpen
              ? <TextLinkBlock title={label} onClick={onOpen} className={cn('text-muted-foreground hover:text-foreground', room)}><span className="block truncate">{label}</span></TextLinkBlock>
              : <span title={label} aria-current="page" className={cn('truncate', room, large && 'font-bold')}>{label}</span>}
            {detail && <span className="ml-1 shrink-0 text-label tabular-nums text-muted-foreground">{detail}</span>}
          </Fragment>
        )
      })}
    </nav>
  )
}
