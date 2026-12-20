import { type Dispatch, type SetStateAction, useState } from 'react'
import { cn } from '@/lib/utils'
import { SETTINGS_CONTROL_CLASS_BLOCK, SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { UI_COLOR_MODE_OPTIONS_BLOCK, UI_THEME_OPTIONS_BLOCK } from '@/components/lego_blocks/units/UIThemeBlock'
import { MarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { HOME_PAGE_CHOICES_BLOCK, setHomePageChoiceBlock, type HomePageChoiceBlock } from '@/services/lego_blocks/units/homePageSettingBlock'
import { useHomePageChoiceBlock } from '@/components/lego_blocks/hooks/shared/useHomePageChoiceBlock'
import { isElectron } from '@/services/orchestrators/runtimeOrch'
import { REGION_FORMAT_CHOICES_BLOCK, readRegionFormatBlock, setRegionFormatBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { setReadingKeepScreenAwake } from '@/services/lego_blocks/units/storageKeyBlock'
import { type UIColorModeId, type UIThemeId } from '@/services/lego_blocks/units/uiThemeBlock'

/** Settings ▸ the theme tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsThemeSectionBlock({
  colorModeId,
  markdownEditorSettings,
  readingKeepScreenAwake,
  setColorModeId,
  setReadingKeepScreenAwakeState,
  setThemeId,
  showDailyHighlights,
  themeId,
  updateMarkdownEditorSettings,
  updateShowDailyHighlights,
}: {
  colorModeId: UIColorModeId
  markdownEditorSettings: MarkdownEditorSettingsBlock
  readingKeepScreenAwake: boolean
  setColorModeId: (colorModeId: UIColorModeId) => void
  setReadingKeepScreenAwakeState: Dispatch<SetStateAction<boolean>>
  setThemeId: (themeId: UIThemeId) => void
  showDailyHighlights: boolean
  themeId: UIThemeId
  updateMarkdownEditorSettings: (nextSettings: MarkdownEditorSettingsBlock) => void
  updateShowDailyHighlights: (next: boolean) => void
}) {
  const homePageChoice = useHomePageChoiceBlock()
  const [regionFormat, setRegionFormatState] = useState(readRegionFormatBlock)
  const regionExample = REGION_FORMAT_CHOICES_BLOCK.find(choice => choice.id === regionFormat)?.example
  return (
    <>
    <>
      <SettingsSectionHeaderBlock
        title="Theme"
        description="How the app looks: shell chrome, color mode, and how documents are drawn."
      />

      <SettingsGroupBlock heading="Appearance">
        <SettingsRowBlock
          label="Chrome Theme"
          description={UI_THEME_OPTIONS_BLOCK.find((option) => option.id === themeId)?.description}
          control={(
            <select
              id="ltm-settings-theme-select"
              value={themeId}
              onChange={(event) => setThemeId(event.target.value as typeof themeId)}
              className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'min-w-[140px]')}
              aria-label="Chrome Theme"
            >
              {UI_THEME_OPTIONS_BLOCK.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        />
        <SettingsRowBlock
          label="Overall Color Mode"
          description={UI_COLOR_MODE_OPTIONS_BLOCK.find((option) => option.id === colorModeId)?.description}
          control={(
            <select
              id="ltm-settings-color-mode-select"
              value={colorModeId}
              onChange={(event) => setColorModeId(event.target.value as typeof colorModeId)}
              className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'min-w-[140px]')}
              aria-label="Overall Color Mode"
            >
              {UI_COLOR_MODE_OPTIONS_BLOCK.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        />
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
        <SettingsRowBlock
          label="Dates and numbers"
          description={`How dates and numbers are written${regionExample ? `: ${regionExample}` : ', as this device is set'}.${isElectron() ? ' Date pickers follow it after the app restarts.' : ''}`}
          control={(
            <select
              id="ltm-settings-region-format-select"
              value={regionFormat}
              onChange={(event) => { setRegionFormatBlock(event.target.value); setRegionFormatState(event.target.value) }}
              className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'min-w-[140px]')}
              aria-label="Dates and numbers"
            >
              {REGION_FORMAT_CHOICES_BLOCK.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="Markdown editor"
        description="How markdown is drawn while you read and write. None of these change the file on disk."
      >
        <SettingsRowBlock
          as="label"
          label="Preserve spaces in view mode"
          description="Keeps repeated and trailing spaces visible."
          control={(
            <Switch
              checked={markdownEditorSettings.preserveSpacesInViewMode}
              onCheckedChange={(checked) => updateMarkdownEditorSettings({
                ...markdownEditorSettings,
                preserveSpacesInViewMode: checked,
              })}
              aria-label="Preserve spaces in view mode"
            />
          )}
        />
        <SettingsRowBlock
          as="label"
          label="Preserve new lines in view mode"
          description="Renders soft line breaks as visible line breaks."
          control={(
            <Switch
              checked={markdownEditorSettings.preserveNewlinesInViewMode}
              onCheckedChange={(checked) => updateMarkdownEditorSettings({
                ...markdownEditorSettings,
                preserveNewlinesInViewMode: checked,
              })}
              aria-label="Preserve new lines in view mode"
            />
          )}
        />
        <SettingsRowBlock
          as="label"
          label="Live preview while editing"
          description="Headings, bold, and links render as a document; the line under your cursor shows its raw markdown. Off gives the plain typewriter feel."
          control={(
            <Switch
              checked={markdownEditorSettings.livePreviewSyntaxHiding}
              onCheckedChange={(checked) => updateMarkdownEditorSettings({
                ...markdownEditorSettings,
                livePreviewSyntaxHiding: checked,
              })}
              aria-label="Live preview while editing"
            />
          )}
        />
        <SettingsRowBlock
          as="label"
          label="Keep the screen on while reading"
          description="Stops the display dimming while a document is open for reading, even in Low Power Mode. Editing, other screens, and the background all release it immediately."
          control={(
            <Switch
              checked={readingKeepScreenAwake}
              onCheckedChange={(checked) => {
                setReadingKeepScreenAwake(checked)
                setReadingKeepScreenAwakeState(checked)
              }}
              aria-label="Keep the screen on while reading"
            />
          )}
        />
        <SettingsRowBlock
          label="Document font"
          description="Applies to reading and editing alike — Mono recreates the typewriter feel."
          control={(
            <>
              <select
                value={markdownEditorSettings.documentFontFamily}
                onChange={(event) => updateMarkdownEditorSettings({
                  ...markdownEditorSettings,
                  documentFontFamily: event.target.value as MarkdownEditorSettingsBlock['documentFontFamily'],
                })}
                className={SETTINGS_CONTROL_CLASS_BLOCK}
                aria-label="Document font family"
              >
                <option value="sans">Sans</option>
                <option value="serif">Serif</option>
                <option value="mono">Mono</option>
              </select>
              <input
                type="number"
                min={12}
                max={24}
                value={markdownEditorSettings.documentFontSizePx}
                onChange={(event) => updateMarkdownEditorSettings({
                  ...markdownEditorSettings,
                  documentFontSizePx: Number(event.target.value),
                })}
                className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-16')}
                aria-label="Document font size in pixels"
              />
              <span className="text-label text-muted-foreground">px</span>
            </>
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
    </>
  )
}
