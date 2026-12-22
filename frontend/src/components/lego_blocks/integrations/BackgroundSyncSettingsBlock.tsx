import { useState } from 'react'
import { SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { isBackgroundSyncOnBlock, setBackgroundSyncOnBlock } from '@/services/lego_blocks/units/backgroundSyncBlock'

/** The row for a tab that fetches while it is closed. Drawn by the app on the tab's page in Settings. */
export default function BackgroundSyncSettingsBlock({ id, label }: { id: string; label: string }) {
  const [on, setOn] = useState(() => isBackgroundSyncOnBlock(id))
  return (
      <SettingsRowBlock
        as="label"
        label={`Fetch with ${label} closed`}
        find="Fetch while closed"
        description="When the app comes to the front. For this Mac only."
        control={(
          <Switch
            checked={on}
            onCheckedChange={(next) => { setBackgroundSyncOnBlock(id, next); setOn(next) }}
            aria-label={`Fetch with ${label} closed`}
          />
        )}
      />
  )
}
