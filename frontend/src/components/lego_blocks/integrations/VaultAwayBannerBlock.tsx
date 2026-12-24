import { useMemo } from 'react'

import VaultUnreadableBannerBlock from '@/components/lego_blocks/integrations/VaultUnreadableBannerBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { useVaultAwayBlock } from '@/components/lego_blocks/hooks/shared/useVaultAwayBlock'
import { VaultGoneErrorBlock } from '@/services/lego_blocks/units/vaultGoneBlock'

/** One line over every page while the folder with the notes cannot be used: it is gone, or it cannot be read. */
export default function VaultAwayBannerBlock({ syncError, onRetry, onBack, onChoose }: {
  syncError: string | undefined
  onRetry: () => void
  onBack: () => void
  /** On the phone, to where another folder is chosen. */
  onChoose?: () => void
}) {
  const { place, choose } = useVaultAwayBlock({ syncError, onBack })
  // What every list and note says of a file then: that it is not there, or that it was not saved.
  const alsoSays = useMemo(() => (place === null ? [] : ['ENOENT', new VaultGoneErrorBlock(place).message]), [place])
  if (place !== null) {
    return (
      <VaultUnreadableBannerBlock
        title="Your folder is not where it was"
        error={`It was at ${place}. What you type is kept on this Mac, and saved when the folder is back or you choose its new place.`}
        alsoSays={alsoSays}
        action={{ label: 'Choose folder…', onClick: () => { void choose() } }}
      />
    )
  }
  if (!syncError) return null
  return (
    <VaultUnreadableBannerBlock
      error={syncError}
      action={{ label: 'Try again', onClick: onRetry }}
      otherAction={onChoose && isCapacitorNative() ? { label: 'Choose folder…', onClick: onChoose } : undefined}
    />
  )
}
