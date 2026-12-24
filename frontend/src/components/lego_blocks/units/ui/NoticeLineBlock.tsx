import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'
import type { TabNoticeToneBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

const NOTICE_TONE_CLASS: Record<TabNoticeToneBlock, string> = {
  plain: 'border-border/70 bg-card text-foreground',
  good: 'border-success-vivid/30 bg-card text-foreground',
  bad: 'border-destructive-vivid/40 bg-card text-foreground',
}

/** Where such lines stand: over everything, at the foot of the window. */
export const NOTICE_PLACE_CLASS_BLOCK = 'pointer-events-none fixed inset-x-0 bottom-[calc(var(--ltm-safe-bottom,0px)+1.25rem)] z-[140] flex flex-col items-center gap-2 px-4 max-sm:bottom-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]'

/** One line at the foot of the window: what happened, one thing to do about it, and a way to put it away. Its place says it aloud. */
export function NoticeLineBlock({ text, tone = 'plain', action, onDismiss }: {
  text: string
  tone?: TabNoticeToneBlock
  action?: { label: string; run: () => unknown }
  onDismiss: () => void
}) {
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'group'}
      className={cn(
        'pointer-events-auto flex max-w-[min(92vw,520px)] items-center gap-3 rounded-panel border px-3.5 py-2.5 text-body shadow-float ltm-animate-fade-in',
        NOTICE_TONE_CLASS[tone],
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full',
          tone === 'good' ? 'bg-success-vivid' : tone === 'bad' ? 'bg-destructive-vivid' : 'bg-muted-foreground/50',
        )}
      />
      <span className="line-clamp-4 min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">{text}</span>
      {action && (
        <Button type="button" variant="outline" size="sm" className="-my-1 shrink-0" onClick={() => { void action.run(); onDismiss() }}>
          {action.label}
        </Button>
      )}
      <IconButtonBlock size="sm" icon={APP_ICONS.close} label="Dismiss" className="-my-1 -mr-1 shrink-0" onClick={onDismiss} />
    </div>
  )
}
