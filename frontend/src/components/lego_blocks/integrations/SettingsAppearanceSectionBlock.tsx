import { useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { InputBlock, NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { UI_COLOR_MODE_OPTIONS_BLOCK, UI_THEME_OPTIONS_BLOCK } from '@/components/lego_blocks/units/UIThemeBlock'
import {
  SELECTION_COLOR_CHOICES_BLOCK,
  SYSTEM_SELECTION_COLOR_SWATCH_BLOCK,
  selectionPictureBlock,
  themePictureBlock,
} from '@/components/lego_blocks/units/settingsThemePreviewPaletteBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { canPinchMagnifyBlock, isPinchMagnifyOnBlock, setPinchMagnifyBlock } from '@/services/lego_blocks/units/pinchMagnifyBlock'
import { dayInFiguresBlock, readDayStyleBlock, setDayStyleBlock, type DayStyleBlock } from '@/services/lego_blocks/units/dayStyleBlock'
import { REGION_FORMAT_CHOICES_BLOCK, readRegionFormatBlock, setRegionFormatBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { TEXT_SIZES_BLOCK, readTextSizeBlock, setTextSizeBlock, type TextSizeChoiceBlock } from '@/services/lego_blocks/units/textSizeChoiceBlock'
import { type UIColorModeId, type UIThemeId } from '@/services/lego_blocks/units/uiThemeBlock'
import { SELECTION_STYLES_BLOCK, readSelectionStyleBlock, showSelectionStyleBlock, type SelectionStyleBlock } from '@/services/lego_blocks/units/selectionStyleBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK, setSelectionStylePreferenceOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'

/** A small picture of a theme: its rail, its sidebar with three rows, and a page. */
function ThemePictureBlock({ themeId }: { themeId: UIThemeId }) {
  const palette = themePictureBlock(themeId)
  return (
    <span className="flex h-[72px] w-full gap-1 overflow-hidden rounded-control p-1.5" style={{ background: palette.frame }} data-ltm-theme={themeId} aria-hidden>
      <span className="flex w-1/4 flex-col gap-1 rounded-[4px] p-1.5" style={{ background: palette.sidebar }}>
        {[0, 1, 2].map(row => <span key={row} className="h-[3px] rounded-full opacity-60" style={{ background: palette.sidebarText }} />)}
      </span>
      <span className="flex flex-1 flex-col gap-1.5 rounded-[5px] p-2" style={{ background: palette.page }}>
        <span className="h-1 w-2/3 rounded-full opacity-50" style={{ background: palette.text }} />
        <span className="h-1 rounded-full opacity-30" style={{ background: palette.text }} />
        <span className="h-1 w-5/6 rounded-full opacity-30" style={{ background: palette.text }} />
      </span>
    </span>
  )
}

/** A small sidebar with its middle row selected, in one of the styles. */
function SelectionPictureBlock({ styleId }: { styleId: SelectionStyleBlock }) {
  return (
    <span className="flex h-14 w-20 max-w-full flex-col justify-center gap-1 overflow-hidden rounded-control bg-sidebar px-1.5" aria-hidden>
      {[false, true, false].map((picked, row) => (
        <span key={row} className={cn('flex h-3.5 items-center rounded-[4px] px-1.5', picked && styleId !== 'flat' && 'shadow-picked-row')} style={picked ? { background: selectionPictureBlock(styleId).fill } : undefined}>
          <span className={cn('h-[3px] rounded-full', picked ? 'w-10' : 'w-8 opacity-60')} style={{ background: picked ? selectionPictureBlock(styleId).text : selectionPictureBlock(styleId).rest }} />
        </span>
      ))}
    </span>
  )
}

/** One of a few looks, shown by a picture of itself with its name below. */
function PictureChoiceBlock({ label, title, isOn, onPick, children }: { label: string; title: string; isOn: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isOn}
      title={title}
      onClick={onPick}
      className="group flex min-w-0 flex-col items-center gap-1.5 rounded-control text-label font-medium focus-visible:outline-none"
    >
      <span className={cn(
        'w-full rounded-control ring-1 ring-border transition-shadow group-focus-visible:ring-2 group-focus-visible:ring-ring',
        isOn && 'ring-2 ring-ring',
      )}>
        {children}
      </span>
      <span className={cn(isOn ? 'text-foreground' : 'text-muted-foreground')}>{label}</span>
    </button>
  )
}

/** Its example is written anew with the region chosen in the row above it. */
function TextSizeRowBlock() {
  const [size, setSize] = useState(readTextSizeBlock)
  const pick = (next: TextSizeChoiceBlock) => { setTextSizeBlock(next); setSize(next) }
  // The iPhone and the iPad have a size of their own in their Settings, to go by or not
  const hasOwn = document.documentElement.hasAttribute('data-ltm-ios')
  return (
    <SettingsRowBlock
      label="Text size"
      inline={hasOwn}
      description={hasOwn ? 'All through the app.' : 'All through the app: notes the most, buttons a little.'}
      control={hasOwn ? (
        <NativeSelectBlock value={size} onChange={(event) => pick(event.target.value as TextSizeChoiceBlock)} className="min-w-[140px]" aria-label="Text size">
          <option value="device">Same as this device</option>
          {TEXT_SIZES_BLOCK.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </NativeSelectBlock>
      ) : (
        <WorkspaceSegmentedBlock ariaLabel="Text size" size="md" value={size === 'device' ? 'default' : size} onChange={(next) => pick(next === 'default' ? 'device' : next)} options={TEXT_SIZES_BLOCK.map(({ id, label }) => ({ value: id, label }))} />
      )}
    />
  )
}

function DayStyleRowBlock() {
  const [dayStyle, setDayStyleState] = useState(readDayStyleBlock)
  return (
    <SettingsRowBlock
      label="Dates in tables and files"
      inline
      description="In words, a file you export has 2026-12-31, which every program reads the same way. In figures, both follow Dates and numbers."
      control={(
        <NativeSelectBlock
          id="ltm-settings-day-style-select"
          value={dayStyle}
          onChange={(event) => { const choice = event.target.value as DayStyleBlock; setDayStyleBlock(choice); setDayStyleState(choice) }}
          className="min-w-[140px]"
          aria-label="Dates in tables and files"
        >
          <option value="plain">In words (Dec 31)</option>
          <option value="figures">In figures ({dayInFiguresBlock('2026-12-31')})</option>
        </NativeSelectBlock>
      )}
    />
  )
}

function PinchMagnifyRowBlock() {
  const [isOn, setIsOn] = useState(isPinchMagnifyOnBlock)
  return (
    <SettingsRowBlock
      label="Pinch to magnify"
      inline
      description="Spread two fingers to look closer at anything in the window; pinch back to return."
      control={<Switch checked={isOn} onCheckedChange={(on) => { setPinchMagnifyBlock(on); setIsOn(on) }} aria-label="Pinch to magnify" />}
    />
  )
}

/** Settings ▸ Appearance: the theme, light or dark, the size of the text, the selection's colour and style, how dates are written, and the pinch. */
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
  const [selectionStyle, setSelectionStyle] = useState(readSelectionStyleBlock)
  const pickSelectionStyle = (style: SelectionStyleBlock) => {
    setSelectionStyle(style)
    showSelectionStyleBlock(style)
    void setSelectionStylePreferenceOrch(style).catch(error => {
      tellFailureBlock('The selection style could not be saved. It may be back to the old choice after a restart.', error, 'Settings')
    })
  }
  const regionExample = REGION_FORMAT_CHOICES_BLOCK.find(choice => choice.id === regionFormat)?.example
  const followsDevice = explorerSelectedColor === DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK
  const pickedDot = SELECTION_COLOR_CHOICES_BLOCK.find(choice => !followsDevice && choice.hex.toLowerCase() === explorerSelectedColor.toLowerCase())
  const customPicked = !followsDevice && !pickedDot
  const dot = 'ltm-touch-reach after:!-inset-x-1 h-6 w-6 shrink-0 rounded-full ring-offset-2 ring-offset-card transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
  return (
    <>
      <SettingsGroupBlock heading="Look" scope="device">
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
        <TextSizeRowBlock />
        <div role="radiogroup" aria-label="Theme" data-settings-label="Theme" className="grid grid-cols-2 gap-3 p-3.5 sm:grid-cols-4">
          {UI_THEME_OPTIONS_BLOCK.map(option => {
            return (
              <PictureChoiceBlock key={option.id} label={option.label} title={option.description} isOn={option.id === themeId} onPick={() => setThemeId(option.id)}>
                <ThemePictureBlock themeId={option.id} />
              </PictureChoiceBlock>
            )
          })}
        </div>
      </SettingsGroupBlock>

      <SettingsGroupBlock>
        <SettingsRowBlock
          label="Selection colour"
          description={`The selected row, the caret and selected text. The first dot follows ${isElectron() ? 'your Mac' : 'the device'}.`}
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
                className={cn(dot, 'relative flex items-center justify-center text-muted-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring ring-1 ring-inset ring-border', customPicked && 'ring-2 ring-foreground')}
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
        <SettingsRowBlock
          label="Selection style"
          description={SELECTION_STYLES_BLOCK.find(style => style.id === selectionStyle)?.description}
          control={(
            <div role="radiogroup" aria-label="Selection style" className="flex min-w-0 gap-2">
              {SELECTION_STYLES_BLOCK.map(style => (
                <PictureChoiceBlock key={style.id} label={style.label} title={style.description} isOn={style.id === selectionStyle} onPick={() => pickSelectionStyle(style.id)}>
                  <SelectionPictureBlock styleId={style.id} />
                </PictureChoiceBlock>
              ))}
            </div>
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock scope="device">
        <SettingsRowBlock
          label="Dates and numbers"
          inline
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
        <DayStyleRowBlock />
        {canPinchMagnifyBlock() && <PinchMagnifyRowBlock />}
      </SettingsGroupBlock>
    </>
  )
}
