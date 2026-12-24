import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { HOME_PAGE_CHOICES_BLOCK, setHomePageChoiceBlock } from '@/services/lego_blocks/integrations/homePageSettingBlock'
import { useHomePageChoiceBlock } from '@/components/lego_blocks/hooks/shared/useHomePageChoiceBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import SettingsMoonSceneSectionBlock from '@/components/lego_blocks/integrations/SettingsMoonSceneSectionBlock'
import { SettingsWebSectionBlock } from '@/components/lego_blocks/integrations/SettingsWebSectionBlock'
import { isSettingsTabHiddenBlock } from '@/services/lego_blocks/units/hiddenSurfacesBlock'

/** Settings ▸ Home: what Home opens on, the moon, and the sites its web cards show. */
export default function SettingsHomeSectionBlock() {
  const homePageChoice = useHomePageChoiceBlock()
  const automaticIsCanvas = isElectron()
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

      <SettingsMoonSceneSectionBlock />
      {!isSettingsTabHiddenBlock('web_bookmarks') && <SettingsWebSectionBlock />}
    </>
  )
}
