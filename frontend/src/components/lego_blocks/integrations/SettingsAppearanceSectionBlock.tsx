import { useState } from 'react'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { InputBlock, NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { UI_COLOR_MODE_OPTIONS_BLOCK, UI_THEME_OPTIONS_BLOCK } from '@/components/lego_blocks/units/UIThemeBlock'
import {
  SELECTION_COLOR_CHOICES_BLOCK,
  SYSTEM_SELECTION_COLOR_SWATCH_BLOCK,
  THEME_PREVIEW_PALETTE_BLOCK,
} from '@/components/lego_blocks/units/settingsThemePreviewPaletteBlock'
import { isElectron } from '@/services/orchestrators/runtimeOrch'
import { REGION_FORMAT_CHOICES_BLOCK, readRegionFormatBlock, setRegionFormatBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { type UIColorModeId, type UIThemeId } from '@/services/lego_blocks/units/uiThemeBlock'
import { DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK } from '@/services/orchestrators/vaultUiPreferencesOrch'

/** A small picture of a theme: its rail, its sidebar with three rows, and a page. */
function ThemePictureBlock({ themeId }: { themeId: UIThemeId }) {
  const palette = THEME_PREVIEW_PALETTE_BLOCK[themeId]
  return (
    <span className="flex h-[72px] w-full gap-1 overflow-hidden rounded-control p-1.5" style={{ background: palette.rail }} aria-hidden>
      <span className="flex w-1/4 flex-col gap-1 rounded-[4px] p-1.5" style={{ background: palette.sidebar }}>
        {[0, 1, 2].map(row => <span key={row} className="h-[3px] rounded-full opacity-60" style={{ background: palette.ink }} />)}
      </span>
      <span className="flex flex-1 flex-col gap-1.5 rounded-[5px] p-2" style={{ background: palette.page }}>
        <span className="h-1 w-2/3 rounded-full opacity-50" style={{ background: palette.ink }} />
        <span className="h-1 rounded-full opacity-30" style={{ background: palette.ink }} />
        <span className="h-1 w-5/6 rounded-full opacity-30" style={{ background: palette.ink }} />
      </span>
    </span>
  )
}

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
  const followsDevice = explorerSelectedColor === DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK
  const pickedDot = SELECTION_COLOR_CHOICES_BLOCK.find(choice => !followsDevice && choice.hex.toLowerCase() === explorerSelectedColor.toLowerCase())
  const customPicked = !followsDevice && !pickedDot
  const dot = 'h-6 w-6 shrink-0 rounded-full ring-offset-2 ring-offset-card transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
  return (
    <>
      <SettingsGroupBlock heading="Theme" scope="device">
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-3 p-3.5 sm:grid-cols-4">
          {UI_THEME_OPTIONS_BLOCK.map(option => {
            const on = option.id === themeId
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={on}
                title={option.description}
                onClick={() => setThemeId(option.id)}
                className="group flex flex-col items-center gap-1.5 rounded-control text-label font-medium focus-visible:outline-none"
              >
                <span className={cn(
                  'w-full rounded-control ring-1 ring-border transition-shadow group-focus-visible:ring-2 group-focus-visible:ring-ring',
                  on && 'ring-2 ring-ring',
                )}>
                  <ThemePictureBlock themeId={option.id} />
                </span>
                <span className={cn(on ? 'text-foreground' : 'text-muted-foreground')}>{option.label}</span>
              </button>
            )
          })}
        </div>
        <SettingsRowBlock
          label="Light or dark"
          description={UI_COLOR_MODE_OPTIONS_BLOCK.find((option) => option.id === colorModeId)?.description}
          control={(
            <WorkspaceSegmentedBlock
              ariaLabel="Light or dark"
              size="md"
              equalWidths
              value={colorModeId}
              onChange={(next) => setColorModeId(next)}
              options={UI_COLOR_MODE_OPTIONS_BLOCK.map(option => ({ value: option.id, label: option.label }))}
            />
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="Selection colour"
        scope="everywhere"
        footnote={`The first dot follows ${isElectron() ? 'your Mac’s own colour' : 'the device: blue here'}.`}
      >
        <SettingsRowBlock
          label="Colour"
          description="The selected file, the selected row, the editor caret, and selected text and its matches."
          control={(
            <div role="radiogroup" aria-label="Selection colour" className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                role="radio"
                aria-checked={followsDevice}
                aria-label="Follow the device"
                title="Follow the device"
                onClick={() => onExplorerSelectedColorChange(DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK)}
                className={cn(dot, followsDevice && 'ring-2 ring-foreground')}
                style={{ background: SYSTEM_SELECTION_COLOR_SWATCH_BLOCK }}
              />
              {SELECTION_COLOR_CHOICES_BLOCK.map(choice => (
                <button
                  key={choice.hex}
                  type="button"
                  role="radio"
                  aria-checked={pickedDot === choice}
                  aria-label={choice.label}
                  title={choice.label}
                  onClick={() => onExplorerSelectedColorChange(choice.hex)}
                  className={cn(dot, pickedDot === choice && 'ring-2 ring-foreground')}
                  style={{ background: choice.hex }}
                />
              ))}
              <label
                title="Another colour"
                className={cn(dot, 'relative flex items-center justify-center text-muted-foreground ring-1 ring-inset ring-border', customPicked && 'ring-2 ring-foreground')}
                style={customPicked ? { background: selectionColor } : undefined}
              >
                {!customPicked && <Plus className="h-3.5 w-3.5" aria-hidden />}
                {/* The shared colour well, laid over the dot unseen: the dot is what shows. */}
                <InputBlock
                  type="color"
                  aria-label="Another colour"
                  value={selectionColor}
                  onChange={(event) => onExplorerSelectedColorChange(event.target.value)}
                  className="absolute inset-0 h-full w-full opacity-0"
                />
              </label>
            </div>
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Dates and numbers" scope="device">
        <SettingsRowBlock
          label="Write dates and numbers"
          description={`${regionExample || 'As this device is set'}.${isElectron() ? ' Date pickers follow it after the app restarts.' : ''}`}
          control={(
            <NativeSelectBlock
              id="ltm-settings-region-format-select"
              value={regionFormat}
              onChange={(event) => { setRegionFormatBlock(event.target.value); setRegionFormatState(event.target.value) }}
              className="min-w-[140px]"
              aria-label="Dates and numbers"
            >
              {REGION_FORMAT_CHOICES_BLOCK.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </NativeSelectBlock>
          )}
        />
      </SettingsGroupBlock>
    </>
  )
}
