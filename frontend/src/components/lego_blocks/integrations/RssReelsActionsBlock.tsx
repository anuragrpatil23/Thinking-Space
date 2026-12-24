import { Layers, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'

/** The bar's buttons, floating over the reels where these take the whole screen. */
export default function RssReelsActionsBlock({ onCycleView, onRefresh, refreshing, onClose }: {
  onCycleView: () => void
  onRefresh: () => void
  refreshing: boolean
  onClose: () => void
}) {
  return (
    <>
      <button
        type="button"
        onClick={onCycleView}
        className="ltm-touch-target shrink-0 rounded-full p-2 text-white/85 hover:bg-white/10 hover:text-white"
        title="Use compact feed view"
      >
        <Layers className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        className="ltm-touch-target shrink-0 rounded-full p-2 text-white/85 hover:bg-white/10 hover:text-white disabled:opacity-40"
        title="Refresh feeds"
      >
        <APP_ICONS.refresh className={cn('h-4 w-4', refreshing && 'animate-spin')} />
      </button>
      <button
        type="button"
        onClick={onClose}
        className="ltm-touch-target shrink-0 rounded-full p-2 text-white/85 hover:bg-white/10 hover:text-white"
        title="Close the feed"
      >
        <X className="h-4 w-4" />
      </button>
    </>
  )
}
