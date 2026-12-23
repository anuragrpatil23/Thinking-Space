import type { ComponentType } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'

/**
 * The one turning mark: something small is being done. In a line of text it comes with its words
 * (StateLineBlock), in a button it takes the icon's place; a page or a panel that is loading has
 * LoadingStateBlock instead. It takes the colour of the text around it, says nothing to a screen
 * reader (the words beside it do), and stands still with reduced motion.
 */
export function SpinnerBlock({ icon: Icon = APP_ICONS.loading, turning = true, className }: {
  /** A button's own icon, when that is what turns: the refresh arrows. */
  icon?: ComponentType<{ className?: string }>
  /** False leaves the icon standing, so a refresh button keeps one icon in one place. */
  turning?: boolean
  /** Another size than 14px. */
  className?: string
}) {
  return (
    // The box turns, not the drawing in it: a box is turned by the compositor alone.
    <span aria-hidden className={cn('inline-flex h-3.5 w-3.5 shrink-0', turning && 'animate-spin motion-reduce:animate-none', className)}>
      <Icon className="h-full w-full" />
    </span>
  )
}
