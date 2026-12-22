import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { EXAMPLE_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { endExampleMentionBlock, isExampleMentionWaitingBlock } from '@/services/lego_blocks/units/exampleTabsShownBlock'

/** Said once, on Home, to someone who just set the app up: there are whole tabs to try. */
export default function ExampleTabsMentionBlock() {
  const [isWaiting, setWaiting] = useState(isExampleMentionWaitingBlock)
  const navigate = useNavigate()
  if (!isWaiting || EXAMPLE_TABS_BLOCK.length === 0) return null
  const end = () => { endExampleMentionBlock(); setWaiting(false) }
  return (
    <aside aria-label="Example tabs" className="fixed inset-x-4 bottom-[calc(var(--ltm-safe-bottom,0px)+5.5rem)] z-20 mx-auto flex max-w-[420px] items-start gap-2 rounded-panel border border-border bg-card p-3 pl-4 text-foreground shadow-popover sm:bottom-6">
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold">See what a tab can do</p>
        <p className="mt-0.5 text-body text-muted-foreground">Three whole tabs to try on made-up files: interviews, customer requests, past exam papers.</p>
        <Button type="button" size="sm" variant="secondary" className="mt-2.5" onClick={() => { end(); navigate('/settings?tab=example_tabs') }}>Look at them</Button>
      </div>
      <IconButtonBlock icon={APP_ICONS.close} label="Not now" onClick={end} />
    </aside>
  )
}
