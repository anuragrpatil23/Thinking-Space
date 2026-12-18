import { cn } from '@/lib/utils'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { setExplorerNumbersShownBlock } from '@/services/lego_blocks/units/explorerNumbersSettingBlock'
import { useExplorerNumbersShownBlock } from '@/components/lego_blocks/hooks/shared/useExplorerNumbersShownBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_CONTROL_CLASS_BLOCK, SETTINGS_PANE_WIDTH_BLOCK, SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK, type ExplorerFolderColorPreferenceBlock, ExplorerIconStyleBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'
import { type SettingsTabId } from '@/components/orchestrators/SettingsOrch'

/** Settings ▸ the explorer tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsExplorerSectionBlock({
  busyAction,
  explorerFolderColorRulesDraft,
  explorerIconStyle,
  explorerRulesDirty,
  explorerSelectedColor,
  onAddExplorerColorRule,
  onExplorerIconStyleChange,
  onExplorerSelectedColorChange,
  onLoadLegacyExplorerColorRules,
  onRemoveExplorerColorRule,
  onResetExplorerColorRules,
  onSaveExplorerColorRules,
  onUpdateExplorerColorRule,
  selectionColor,
}: {
  busyAction: SettingsTabId | null
  explorerFolderColorRulesDraft: ExplorerFolderColorPreferenceBlock[]
  explorerIconStyle: ExplorerIconStyleBlock
  explorerRulesDirty: boolean
  explorerSelectedColor: string
  onAddExplorerColorRule: () => void
  onExplorerIconStyleChange: (nextStyle: ExplorerIconStyleBlock) => void
  onExplorerSelectedColorChange: (nextColor: string) => void
  onLoadLegacyExplorerColorRules: () => void
  onRemoveExplorerColorRule: (ruleId: string) => void
  onResetExplorerColorRules: () => void
  onSaveExplorerColorRules: () => Promise<void>
  onUpdateExplorerColorRule: (ruleId: string, patch: Partial<ExplorerFolderColorPreferenceBlock>) => void
  selectionColor: string
}) {
  const numbersShown = useExplorerNumbersShownBlock()
  return (
    <>
    <>
      <SettingsSectionHeaderBlock
        title="Explorer"
        description="Icon style and folder colors for the file tree. Saved in your Thinking Space UI preferences."
      />

      <SettingsGroupBlock heading="Appearance">
        <SettingsRowBlock
          label="Icon style"
          description="Outline reads lighter; filled reads denser."
          control={(
            <select
              id="ltm-settings-explorer-icon-style-select"
              value={explorerIconStyle}
              onChange={(event) => onExplorerIconStyleChange(event.target.value as ExplorerIconStyleBlock)}
              className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'min-w-[140px]')}
              aria-label="Explorer icon style"
            >
              <option value="outline">Outline</option>
              <option value="filled">Filled</option>
            </select>
          )}
        />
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
        <SettingsRowBlock
          as="label"
          label="Number the open folder's items"
          description="Puts 1, 2, 3 … on the folders and files inside the folder you have open."
          control={(
            <Switch
              checked={numbersShown}
              onCheckedChange={setExplorerNumbersShownBlock}
              aria-label="Number the open folder's items"
            />
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="Folder color rules"
        description="Each rule colors a folder icon by relative path. Enable descendants to apply the color to nested folders."
      >
        {explorerFolderColorRulesDraft.length === 0 && (
          <SettingsRowBlock
            label="No custom rules yet"
            description="Add one to color explorer folders."
          />
        )}
        {explorerFolderColorRulesDraft.map((rule) => (
          <SettingsRowBlock key={rule.id} stacked className="gap-2">
            <div className="grid gap-2 md:grid-cols-[1fr_auto_auto_auto] md:items-center">
              <SettingsTextInputBlock
                value={rule.folderPath}
                onChange={(next) => onUpdateExplorerColorRule(rule.id, { folderPath: next })}
                placeholder="example/folder/path"
                ariaLabel="Folder path"
                className="w-full"
              />
              <input
                type="color"
                value={rule.color}
                onChange={(event) => onUpdateExplorerColorRule(rule.id, { color: event.target.value })}
                className="h-8 w-12 cursor-pointer rounded-md border border-input bg-background p-1"
                aria-label={`Color for ${rule.folderPath || 'new rule'}`}
              />
              <label className="inline-flex h-8 items-center gap-2 text-label text-muted-foreground">
                <input
                  type="checkbox"
                  checked={rule.includeDescendants}
                  onChange={(event) => onUpdateExplorerColorRule(rule.id, { includeDescendants: event.target.checked })}
                  className="h-4 w-4"
                />
                Descendants
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-muted-foreground"
                onClick={() => onRemoveExplorerColorRule(rule.id)}
              >
                Remove
              </Button>
            </div>
          </SettingsRowBlock>
        ))}
      </SettingsGroupBlock>

      <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
        <Button
          type="button"
          onClick={() => { void onSaveExplorerColorRules() }}
          disabled={busyAction === 'explorer' || !explorerRulesDirty}
        >
          {busyAction === 'explorer' ? 'Saving...' : 'Save Explorer Settings'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onAddExplorerColorRule}
        >
          Add Rule
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onLoadLegacyExplorerColorRules}
        >
          Load Legacy Preset
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onResetExplorerColorRules}
          disabled={busyAction === 'explorer' || !explorerRulesDirty}
        >
          Reset
        </Button>
      </div>
    </>
    </>
  )
}
