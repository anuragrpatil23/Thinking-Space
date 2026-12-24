import { useEffect } from 'react'
import { BannerBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { setAppBannerBlock } from '@/services/lego_blocks/units/appBannerBlock'

/** The whole folder cannot be read (its disk is gone): said once, over every page, in place of each page's own box. */
export default function VaultUnreadableBannerBlock({ title = 'Your folder could not be read', error, alsoSays, action, otherAction }: {
  title?: string
  error: string
  /** The same in other words, for the pieces of a page that would say it again. */
  alsoSays?: readonly string[]
  action: { label: string; onClick: () => void }
  otherAction?: { label: string; onClick: () => void }
}) {
  useEffect(() => {
    setAppBannerBlock(error, ...(alsoSays ?? []))
    return () => setAppBannerBlock()
  }, [error, alsoSays])
  return (
    // Above the iPhone's own bar at the bottom, which lies over the page.
    <div className="fixed inset-x-4 bottom-[calc(var(--ltm-safe-bottom,0px)+1rem)] z-[90] mx-auto max-w-xl rounded-panel bg-card shadow-float [html[data-ltm-ios-phone=true]_&]:bottom-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]">
      <BannerBlock tone="bad" title={title} action={action} otherAction={otherAction}>{error}</BannerBlock>
    </div>
  )
}
