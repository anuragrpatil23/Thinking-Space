import { useEffect, useState } from 'react'
import { update as Update } from '@/components/lego_blocks/units/ui/appIconsBlock'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import { RailLabelBlock, railItemShapeBlock } from '@/components/lego_blocks/units/RailLabelBlock'
import { RAIL_ICON_CLASS } from '@/components/lego_blocks/units/appShellPartsBlock'
import { restartForUpdateBlock, watchUpdateReadyBlock } from '@/services/lego_blocks/integrations/updateReadyBlock'
import { cn } from '@/lib/utils'

/** Longer than quitting takes when a page still saves: then it did not go, and can be pressed again. */
const GIVEN_UP_AFTER_MS = 60_000

/**
 * "Update ready", at the foot of the rail, only while there is one. It asks for nothing: left alone, the new version
 * goes in when nobody is at the Mac. Pressed, the app restarts now.
 */
export default function UpdateReadyRailBlock() {
  const [isReady, setIsReady] = useState(false)
  const [isRestarting, setIsRestarting] = useState(false)
  useEffect(() => watchUpdateReadyBlock(setIsReady), [])
  useEffect(() => {
    if (!isRestarting) return
    const timer = setTimeout(() => setIsRestarting(false), GIVEN_UP_AFTER_MS)
    return () => clearTimeout(timer)
  }, [isRestarting])
  // Once it is being put in there is no longer one that is ready, but the app is still here for a moment.
  if (!isReady && !isRestarting) return null
  const restart = async () => {
    setIsRestarting(true)
    if (await restartForUpdateBlock()) return
    // Nothing is there to put it in any more: a button that does nothing would be worse than none.
    setIsRestarting(false)
    setIsReady(false)
  }
  const words = isRestarting ? 'Restarting…' : 'Update ready · Restart'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={words}
          aria-busy={isRestarting}
          disabled={isRestarting}
          onClick={() => { void restart() }}
          className={cn('ltm-motion-fast ltm-touch-row ltm-rail-item flex w-full items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors hover:bg-primary/20', railItemShapeBlock(true))}
        >
          {isRestarting ? <SpinnerBlock className={RAIL_ICON_CLASS} /> : <Update className={RAIL_ICON_CLASS} />}
          {/* Its name is always there: nobody knows this icon, which is seldom on the rail. */}
          <RailLabelBlock text="Update" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="right">{isRestarting ? words : 'Update ready. Restart now, or it goes in by itself when you are away.'}</TooltipContent>
    </Tooltip>
  )
}
