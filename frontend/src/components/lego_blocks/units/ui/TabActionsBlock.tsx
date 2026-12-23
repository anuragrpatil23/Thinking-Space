import { forwardRef, type ComponentType } from 'react'
import { Button, type ButtonProps } from '@/components/lego_blocks/units/ui/button'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { cn } from '@/lib/utils'

/** One thing a person can do: a button on a page, a panel or a row. */
export interface TabActionBlock {
  key: string
  label: string
  onClick: () => void
  icon?: ComponentType<{ className?: string }>
  /** The one main thing to do here. At most one per bar; it is drawn filled. */
  primary?: boolean
  /** Removes or cannot be undone: drawn in red inside the menu, and never as a bare button. */
  destructive?: boolean
  disabled?: boolean
  /** It is being done: its button is held with a spinner; behind the menu, the menu's own button is. */
  busy?: boolean
}

/**
 * A row of actions that decides for itself what fits. The primary action and
 * the next one or two show as buttons; everything else, and every destructive
 * action, goes behind a "more" menu. Give it every action the place has and
 * let it choose: a page with six buttons in a row is the mess this prevents.
 */
export function ActionBarBlock({
  actions,
  maxButtons,
  look = 'words',
  className,
}: {
  actions: TabActionBlock[]
  /** How many show as buttons before the menu takes the rest. Default 3 (1 on a phone). */
  maxButtons?: number
  /** `icons`, in a page's header: all but the primary one are their icon, with the words as the tooltip. */
  look?: 'words' | 'icons'
  className?: string
}) {
  const { isPhone } = useTabLayoutBlock()
  const limit = maxButtons ?? (isPhone ? 1 : 3)
  const ordered = [...actions].sort((a, b) => Number(Boolean(b.primary)) - Number(Boolean(a.primary)))
  const buttons = ordered.filter(action => !action.destructive).slice(0, limit)
  const menu = ordered.filter(action => !buttons.includes(action))
  if (actions.length === 0) return null
  return (
    <div className={cn('flex shrink-0 items-center', look === 'icons' ? 'gap-1' : 'gap-2', className)}>
      {buttons.map((action) => {
        const Icon = action.icon
        if (look === 'icons' && Icon && !action.primary) return <IconButtonBlock key={action.key} icon={Icon} label={action.label} disabled={action.disabled} busy={action.busy} onClick={action.onClick} />
        return (
          <Button
            key={action.key}
            type="button"
            variant={action.primary ? 'default' : 'outline'}
            disabled={action.disabled}
            busy={action.busy}
            onClick={action.onClick}
          >
            {Icon && <Icon />}
            {action.label}
          </Button>
        )
      })}
      {menu.length > 0 && (
        <OverflowMenuButtonBlock
          entries={menu.map(action => ({
            key: action.key,
            label: action.label,
            onClick: action.onClick,
            disabled: action.disabled,
            destructive: action.destructive,
            busy: action.busy,
          }))}
        />
      )}
    </div>
  )
}

export interface IconButtonBlockProps extends Omit<ButtonProps, 'asChild' | 'square' | 'variant' | 'children' | 'aria-label'> {
  icon: ComponentType<{ className?: string }>
  label: string
  /** Drawn pressed, for a toggle that is on. */
  active?: boolean
  /** Where the label shows. */
  side?: 'top' | 'bottom' | 'left' | 'right'
}

/** A button that is only an icon. `label` is required: it is the tooltip and what a screen reader says. */
export const IconButtonBlock = forwardRef<HTMLButtonElement, IconButtonBlockProps>(function IconButtonBlock(
  { icon: Icon, label, active, on = active, side, ...props },
  ref,
) {
  return (
    <TooltipProvider delayDuration={400}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button ref={ref} type="button" square aria-label={label} on={on} {...props}>
            <Icon />
          </Button>
        </TooltipTrigger>
        <TooltipContent side={side}>{props.done || label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
})
