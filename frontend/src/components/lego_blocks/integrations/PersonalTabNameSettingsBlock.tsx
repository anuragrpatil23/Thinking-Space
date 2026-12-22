import { useState } from 'react'
import type { PersonalTabManifestBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { cleanPersonalTabNameBlock, personalTabNameBlock, type PersonalTabNameBlock } from '@/services/lego_blocks/units/personalTabNamesBlock'
import { savePersonalTabNameOrch } from '@/services/orchestrators/personalTabNamesOrch'

/** The tab's name and icon, as the person wants them. Drawn by the app on every personal tab's page in Settings. */
export default function PersonalTabNameSettingsBlock({ tab }: { tab: PersonalTabManifestBlock }) {
  const [typed, setTyped] = useState<PersonalTabNameBlock>(() => personalTabNameBlock(tab.id))
  const keep = () => {
    const next = cleanPersonalTabNameBlock(typed)
    setTyped(next)
    const now = personalTabNameBlock(tab.id)
    if (next.label === now.label && next.iconText === now.iconText) return
    void savePersonalTabNameOrch(tab.id, next).catch(error => tellFailureBlock('The tab’s name and icon could not be saved.', error, 'Settings'))
  }
  return (
    <SettingsGroupBlock heading="Name and icon">
      <SettingsRowBlock
        as="label"
        label="Label"
        description={`Shown in the side rail and the tab strip, on every device. Blank uses “${tab.label}”.`}
        control={(
          <SettingsTextInputBlock value={typed.label} onChange={label => setTyped(prev => ({ ...prev, label }))} onBlur={keep} blurOnCommit placeholder={tab.label} ariaLabel="Label" className="w-[220px]" />
        )}
      />
      <SettingsRowBlock
        as="label"
        label="Icon"
        description="Up to three letters, or an emoji. Blank uses the tab’s own icon."
        control={(
          <SettingsTextInputBlock value={typed.iconText} onChange={iconText => setTyped(prev => ({ ...prev, iconText }))} onBlur={keep} blurOnCommit placeholder={tab.iconText ?? 'Default'} ariaLabel="Icon" className="w-[220px]" />
        )}
      />
    </SettingsGroupBlock>
  )
}
