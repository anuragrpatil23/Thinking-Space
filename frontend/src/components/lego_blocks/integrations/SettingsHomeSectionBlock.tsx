import { useEffect, useState } from 'react'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { HOME_PAGE_CHOICES_BLOCK, setHomePageChoiceBlock } from '@/services/lego_blocks/integrations/homePageSettingBlock'
import { useHomePageChoiceBlock } from '@/components/lego_blocks/hooks/shared/useHomePageChoiceBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { readVaultUiPreferencesOrch, setShowDailyHighlightsPreferenceOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import SettingsMoonSceneSectionBlock from '@/components/lego_blocks/integrations/SettingsMoonSceneSectionBlock'
import { SettingsWebSectionBlock } from '@/components/lego_blocks/integrations/SettingsWebSectionBlock'
import { isSettingsTabHiddenBlock } from '@/services/lego_blocks/units/hiddenSurfacesBlock'

/** Settings ▸ Home: what Home opens on, the dashboard's daily tiles, the moon, and the sites its web cards show. */
export default function SettingsHomeSectionBlock() {
  const homePageChoice = useHomePageChoiceBlock()
  const [showDailyHighlights, setShowDailyHighlights] = useState(false)
  useEffect(() => {
    let live = true
    void readVaultUiPreferencesOrch().then(prefs => { if (live) setShowDailyHighlights(prefs.showDailyHighlights) }).catch(() => { /* keep the default */ })
    return () => { live = false }
  }, [])
  const updateShowDailyHighlights = (next: boolean) => {
    setShowDailyHighlights(next)
    void setShowDailyHighlightsPreferenceOrch(next).catch(err => tellFailureBlock('The daily tiles setting could not be saved. It may be back to the old choice after a restart.', err, 'Settings'))
  }
  const automaticIsCanvas = isElectron()
  const opensDashboard = homePageChoice === 'dashboard' || (homePageChoice === 'auto' && !automaticIsCanvas)
  return (
    <>
      <SettingsGroupBlock scope="device">
        <SettingsRowBlock
          label="Home opens on"
          description={homePageChoice === 'auto' ? `Automatic is ${automaticIsCanvas ? 'the canvas' : 'the dashboard'} here.` : undefined}
          control={(
            <WorkspaceSegmentedBlock
              ariaLabel="Home opens on"
              size="md"
              equalWidths
              value={homePageChoice}
              onChange={(next) => setHomePageChoiceBlock(next)}
              options={HOME_PAGE_CHOICES_BLOCK.map(option => ({ value: option.id, label: option.label }))}
            />
          )}
        />
      </SettingsGroupBlock>

      {/* Only the dashboard has these tiles; with the canvas as Home the switch would do nothing. */}
      {opensDashboard && (
        <SettingsGroupBlock heading="Dashboard">
          <SettingsRowBlock
            as="label"
            label="Daily insight and memorization tiles"
            description="Counts for today, with the latest ones."
            control={<Switch checked={showDailyHighlights} onCheckedChange={updateShowDailyHighlights} aria-label="Show daily insight and memorization tiles" />}
          />
        </SettingsGroupBlock>
      )}

      <SettingsMoonSceneSectionBlock />
      {!isSettingsTabHiddenBlock('web_bookmarks') && <SettingsWebSectionBlock />}
    </>
  )
}
