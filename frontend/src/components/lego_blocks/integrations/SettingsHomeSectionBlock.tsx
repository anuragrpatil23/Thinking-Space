import { cn } from '@/lib/utils'
import { SETTINGS_CONTROL_CLASS_BLOCK, SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { HOME_PAGE_CHOICES_BLOCK, setHomePageChoiceBlock, type HomePageChoiceBlock } from '@/services/lego_blocks/units/homePageSettingBlock'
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
      <SettingsGroupBlock heading="Home page">
        <SettingsRowBlock
          label="Home page"
          description={`What Home opens on this device. Automatic is ${isElectron() ? 'the canvas' : 'the dashboard'} here.`}
          control={(
            <select
              id="ltm-settings-home-page-select"
              value={homePageChoice}
              onChange={(event) => setHomePageChoiceBlock(event.target.value as HomePageChoiceBlock)}
              className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'min-w-[140px]')}
              aria-label="Home page"
            >
              {HOME_PAGE_CHOICES_BLOCK.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="Home dashboard"
        footnote={'Needs daily insight notes and memorization sessions to be meaningful — off by default.'}
      >
        <SettingsRowBlock
          as="label"
          label="Show daily insight & memorization tiles"
          description={'Adds "Insights today" / "Memorized today" counters plus most-recent rows.'}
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
