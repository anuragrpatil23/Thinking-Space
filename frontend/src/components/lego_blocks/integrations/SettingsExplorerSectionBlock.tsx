import { cn } from '@/lib/utils'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { setExplorerNumbersShownBlock } from '@/services/lego_blocks/units/explorerNumbersSettingBlock'
import { useExplorerNumbersShownBlock } from '@/components/lego_blocks/hooks/shared/useExplorerNumbersShownBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { SETTINGS_PANE_WIDTH_BLOCK, SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { type ExplorerFolderColorPreferenceBlock, ExplorerIconStyleBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'

/** Settings ▸ the explorer tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsExplorerSectionBlock({
  explorerFolderColorRulesDraft,
  explorerIconStyle,
  onAddExplorerColorRule,
  onExplorerIconStyleChange,
  onRemoveExplorerColorRule,
  onUpdateExplorerColorRule,
}: {
  explorerFolderColorRulesDraft: ExplorerFolderColorPreferenceBlock[]
  explorerIconStyle: ExplorerIconStyleBlock
  onAddExplorerColorRule: () => void
  onExplorerIconStyleChange: (nextStyle: ExplorerIconStyleBlock) => void
  onRemoveExplorerColorRule: (ruleId: string) => void
  onUpdateExplorerColorRule: (ruleId: string, patch: Partial<ExplorerFolderColorPreferenceBlock>) => void
}) {
  const numbersShown = useExplorerNumbersShownBlock()
  return (
    <>
    <>
      <SettingsGroupBlock heading="Icons" scope="everywhere">
        <SettingsRowBlock
          label="Icon style"
          description="Outline reads lighter; filled reads denser."
          control={(
            <WorkspaceSegmentedBlock
              ariaLabel="Explorer icon style"
              size="md"
              equalWidths
              value={explorerIconStyle}
              onChange={onExplorerIconStyleChange}
              options={[{ value: 'outline', label: 'Outline' }, { value: 'filled', label: 'Filled' }]}
            />
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Numbers" scope="device">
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
        heading="Folder colours"
        scope="everywhere"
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
        <Button type="button" variant="outline" onClick={onAddExplorerColorRule}>
          Add a folder colour
        </Button>
      </div>
    </>
    </>
  )
}
