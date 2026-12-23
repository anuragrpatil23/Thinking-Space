import { NumberFieldBlock, SelectFieldBlock, SettingsGroupBlock, SettingsRowBlock } from '@/components/kit/UIKit'
import { useTabSettingsBlock } from '@/components/kit/DataKit'
import { WEIGHT_SETTINGS_DEFAULTS } from './weightLogBlock'

// STARTER: the tab's page in Settings → Your tabs (tab.tsx gives `settings`). The same choices
// the tab keeps with useTabSettingsBlock, so a change here shows in the tab, and the reverse.
export default function DailyLogSettingsOrch() {
  const [settings, setSettings] = useTabSettingsBlock('starter-daily-log', WEIGHT_SETTINGS_DEFAULTS)
  return (
    <SettingsGroupBlock scope="everywhere" heading="Goal and chart">
      <SettingsRowBlock
        label="Goal"
        description="Shown as a line on the chart. Leave it empty for none."
        control={<NumberFieldBlock value={settings.goalKg} onChange={goalKg => setSettings({ goalKg })} unit="kg" min={0} />}
      />
      <SettingsRowBlock
        label="Chart shows"
        description="How far back the chart starts when the tab opens."
        control={(
          <SelectFieldBlock
            value={settings.range}
            onChange={range => setSettings({ range })}
            options={[{ value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }, { value: 'all', label: 'Everything' }]}
          />
        )}
      />
    </SettingsGroupBlock>
  )
}
