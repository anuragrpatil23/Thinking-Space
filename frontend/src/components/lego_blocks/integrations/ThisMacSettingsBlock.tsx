import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { useLidAwakeBlock } from '@/components/lego_blocks/hooks/shared/useLidAwakeBlock'
import type { LidAwakeStateBlock } from '@/services/lego_blocks/units/lidAwakeTypesBlock'
import { thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'

function wordsOf(state: LidAwakeStateBlock, isAsking: boolean): string {
  if (!state.can) return { 'not-a-mac': 'Works on Macs only.', 'no-lid': 'For Macs only, and this one has no lid.', development: 'For Macs only, in the installed app.' }[state.why]
  if (isAsking) return 'Waiting for your Mac’s password…'
  if (state.isOlder) return 'On, with a helper from an older version. Switch it off and on to renew it.'
  if (state.isOn) return state.isPluggedIn ? 'On: plugged in, so this Mac stays awake.' : 'On, but on battery now, so this Mac sleeps as usual.'
  return 'For Macs only. On battery it still sleeps, three minutes after the charger is out. Asks for your Mac’s password.'
}

/** Settings ▸ Advanced: what goes on by itself on this computer, whether the app is open or not. */
export default function ThisMacSettingsBlock() {
  const { state, isAsking, change } = useLidAwakeBlock()
  if (!state) return null
  return (
    <SettingsGroupBlock heading={thisDeviceLabelBlock()}>
      <SettingsRowBlock
        as="label"
        label="Keep working with the lid closed, on the charger"
        description={wordsOf(state, isAsking)}
        control={<Switch checked={state.can && state.isOn} disabled={!state.can || isAsking} onCheckedChange={(next) => { void change(next) }} aria-label="Keep working with the lid closed, on the charger" />}
      />
    </SettingsGroupBlock>
  )
}
