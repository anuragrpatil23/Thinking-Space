import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { HOME_PAGE_CHOICES_BLOCK, setHomePageChoiceBlock } from '@/services/lego_blocks/units/homePageSettingBlock'
import { useHomePageChoiceBlock } from '@/components/lego_blocks/hooks/shared/useHomePageChoiceBlock'
import { isElectron } from '@/services/orchestrators/runtimeOrch'

/** Settings ▸ Home, its first groups: what Home opens on, and the dashboard's daily tiles. The Moon scene and the web cards' sites follow on the same page. */
export default function SettingsHomeSectionBlock({
  showDailyHighlights,
  updateShowDailyHighlights,
}: {
  showDailyHighlights: boolean
  updateShowDailyHighlights: (next: boolean) => void
}) {
  const homePageChoice = useHomePageChoiceBlock()
  return (
    <>
      <SettingsGroupBlock heading="Home page" scope="device">
        <SettingsRowBlock
          label="Opens on"
          description={`Automatic is ${isElectron() ? 'the canvas' : 'the dashboard'} here.`}
          control={(
            <WorkspaceSegmentedBlock
              ariaLabel="Home page"
              size="md"
              equalWidths
              value={homePageChoice}
              onChange={(next) => setHomePageChoiceBlock(next)}
              options={HOME_PAGE_CHOICES_BLOCK.map(option => ({ value: option.id, label: option.label }))}
            />
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="Dashboard"
        scope="everywhere"
        footnote="Needs daily insight notes and memorization sessions to mean anything, so it starts off."
      >
        <SettingsRowBlock
          as="label"
          label="Daily insight and memorization tiles"
          description={'Adds "Insights today" and "Memorized today" counts, with the latest rows.'}
          control={(
            <Switch
              checked={showDailyHighlights}
              onCheckedChange={updateShowDailyHighlights}
              aria-label="Show daily insight and memorization tiles"
            />
          )}
        />
      </SettingsGroupBlock>
    </>
  )
}
