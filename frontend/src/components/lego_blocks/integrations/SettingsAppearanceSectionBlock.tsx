import { useState } from 'react'
import { cn } from '@/lib/utils'
import { SETTINGS_CONTROL_CLASS_BLOCK, SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { UI_COLOR_MODE_OPTIONS_BLOCK, UI_THEME_OPTIONS_BLOCK } from '@/components/lego_blocks/units/UIThemeBlock'
import { isElectron } from '@/services/orchestrators/runtimeOrch'
import { REGION_FORMAT_CHOICES_BLOCK, readRegionFormatBlock, setRegionFormatBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { type UIColorModeId, type UIThemeId } from '@/services/lego_blocks/units/uiThemeBlock'
import { DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK } from '@/services/orchestrators/vaultUiPreferencesOrch'

/** Settings ▸ Appearance: the theme, light or dark, the selection colour, and how dates are written. */
export default function SettingsAppearanceSectionBlock({
  colorModeId,
  explorerSelectedColor,
  onExplorerSelectedColorChange,
  selectionColor,
  setColorModeId,
  setThemeId,
  themeId,
}: {
  colorModeId: UIColorModeId
  explorerSelectedColor: string
  onExplorerSelectedColorChange: (nextColor: string) => void
  selectionColor: string
  setColorModeId: (colorModeId: UIColorModeId) => void
  setThemeId: (themeId: UIThemeId) => void
  themeId: UIThemeId
}) {
  const [regionFormat, setRegionFormatState] = useState(readRegionFormatBlock)
  const regionExample = REGION_FORMAT_CHOICES_BLOCK.find(choice => choice.id === regionFormat)?.example
  return (
    <>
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
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Selection colour">
        <SettingsRowBlock
          label="Selected item color"
          description="One accent, everywhere something is selected: the explorer file, the RSS feed row, the editor caret, and selected text and its matches. Follows your Mac's own color until you pick one; blue on other devices."
          control={(
            <>
              <input
                type="color"
                aria-label="Selected item color"
                value={selectionColor}
                onChange={(event) => onExplorerSelectedColorChange(event.target.value)}
                className="h-8 w-12 cursor-pointer rounded-md border border-input bg-background p-1"
              />
              <button
                type="button"
                onClick={() => onExplorerSelectedColorChange(DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK)}
                disabled={explorerSelectedColor === DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK}
                className="rounded-md border border-input px-2.5 py-1 text-label text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                Reset
              </button>
            </>
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Dates and numbers">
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
    </>
  )
}
