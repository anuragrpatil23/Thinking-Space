import { useEffect } from 'react'
import { BannerBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { setAppBannerBlock } from '@/services/lego_blocks/units/appBannerBlock'

/** The whole folder cannot be read (its disk is gone): said once, over every page, in place of each page's own box. */
export default function VaultUnreadableBannerBlock({ error, onRetry }: { error: string; onRetry: () => void }) {
  useEffect(() => {
    setAppBannerBlock(error)
    return () => setAppBannerBlock(null)
  }, [error])
  return (
    <div className="fixed inset-x-4 bottom-[calc(var(--ltm-safe-bottom,0px)+1rem)] z-[90] mx-auto max-w-xl rounded-panel bg-card shadow-float">
      <BannerBlock tone="bad" title="Your folder could not be read" action={{ label: 'Try again', onClick: onRetry }}>{error}</BannerBlock>
    </div>
  )
}
