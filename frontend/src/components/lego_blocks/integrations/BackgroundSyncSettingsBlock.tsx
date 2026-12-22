import { useState } from 'react'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { isBackgroundSyncOnBlock, setBackgroundSyncOnBlock } from '@/services/lego_blocks/units/backgroundSyncBlock'

/** The switch for a tab that syncs while it is closed. Drawn by the app on the tab's page in Settings. */
export default function BackgroundSyncSettingsBlock({ id, label }: { id: string; label: string }) {
  const [on, setOn] = useState(() => isBackgroundSyncOnBlock(id))
  return (
    <SettingsGroupBlock heading="Sync" scope="device">
      <SettingsRowBlock
        as="label"
        label="Sync in the background"
        description={`Fetches what is due whenever the desktop app comes to the front, even with ${label} closed. Off, it fetches only while ${label} is open. For this computer only.`}
        control={(
          <Switch
            checked={on}
            onCheckedChange={(next) => { setBackgroundSyncOnBlock(id, next); setOn(next) }}
            aria-label={`Sync ${label} in the background`}
          />
        )}
      />
    </SettingsGroupBlock>
  )
}
