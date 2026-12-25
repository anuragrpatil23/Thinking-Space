import { useState } from 'react'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { setExplorerNumbersShownBlock } from '@/services/lego_blocks/units/explorerNumbersSettingBlock'
import { setExplorerWayShownBlock } from '@/services/lego_blocks/units/explorerWaySettingBlock'
import { useExplorerWayShownBlock } from '@/components/lego_blocks/hooks/shared/useExplorerWayShownBlock'
import { useExplorerNumbersShownBlock } from '@/components/lego_blocks/hooks/shared/useExplorerNumbersShownBlock'
import { useExplorerColorSettingsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerColorSettingsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { FieldBlock, SwitchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsDotBlock, SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import FolderPickDialogBlock from '@/components/lego_blocks/integrations/FolderPickDialogBlock'
import { type ExplorerFolderColorPreferenceBlock, type ExplorerIconStyleBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'

/** Settings ▸ Files: the file list's icons, its numbers, and the folders with a colour of their own. */
export default function SettingsExplorerSectionBlock({
  explorerFolderColorRules,
  explorerIconStyle,
  onExplorerFolderColorRulesChange,
  onExplorerIconStyleChange,
}: {
  explorerFolderColorRules: ExplorerFolderColorPreferenceBlock[]
  explorerIconStyle: ExplorerIconStyleBlock
  onExplorerFolderColorRulesChange: (nextRules: ExplorerFolderColorPreferenceBlock[]) => Promise<void> | void
  onExplorerIconStyleChange: (nextStyle: ExplorerIconStyleBlock) => void
}) {
  const numbersShown = useExplorerNumbersShownBlock()
  const wayShown = useExplorerWayShownBlock()
  const colours = useExplorerColorSettingsBlock({ explorerFolderColorRules, onExplorerFolderColorRulesChange })
  const [openId, setOpenId] = useState<string | null>(null)
  /** The folder is being chosen: for a new colour, or for the open one. */
  const [picking, setPicking] = useState<'new' | 'open' | null>(null)
  const open = colours.explorerFolderColorRulesDraft.find(rule => rule.id === openId)
  return (
    <>
      <SettingsGroupBlock>
        <SettingsRowBlock
          label="Icons"
          control={(
            <WorkspaceSegmentedBlock
              ariaLabel="Icons in the file list"
              size="md"
              equalWidths
              value={explorerIconStyle}
              onChange={onExplorerIconStyleChange}
              options={[{ value: 'outline', label: 'Outline' }, { value: 'filled', label: 'Filled' }]}
            />
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock scope="device">
        <SettingsRowBlock
          as="label"
          label="Number what is in the open folder"
          description="1, 2, 3 beside each file and folder."
          control={<Switch checked={numbersShown} onCheckedChange={setExplorerNumbersShownBlock} aria-label="Number what is in the open folder" />}
        />
        <SettingsRowBlock
          as="label"
          label="Show the way to the open folder"
          description="Lines beside the list, and grey on each folder down to it."
          control={<Switch checked={wayShown} onCheckedChange={setExplorerWayShownBlock} aria-label="Show the way to the open folder" />}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Folder colours">
        {colours.explorerFolderColorRulesDraft.map(rule => (
          <SettingsOpenRowBlock
            key={rule.id}
            leading={<SettingsDotBlock color={rule.color} />}
            label={rule.folderPath}
            description={rule.includeDescendants ? 'And the folders inside it' : 'This folder only'}
            onOpen={() => setOpenId(rule.id)}
          />
        ))}
        <SettingsAddRowBlock label="Colour a folder" onAdd={() => setPicking('new')} />
      </SettingsGroupBlock>

      {open && picking === null && (
        <DialogBlock
          title={open.folderPath}
          onClose={() => setOpenId(null)}
          footer={(
            <>
              <Button type="button" variant="outline" className="mr-auto" onClick={() => { colours.onRemoveExplorerColorRule(open.id); setOpenId(null) }}>Remove colour</Button>
              <Button type="button" variant="outline" onClick={() => setPicking('open')}>Choose another folder</Button>
              <Button type="button" onClick={() => setOpenId(null)}>Done</Button>
            </>
          )}
        >
          <FieldBlock label="Colour" htmlFor="ltm-folder-colour">
            <InputBlock id="ltm-folder-colour" type="color" value={open.color} onChange={event => colours.onUpdateExplorerColorRule(open.id, { color: event.target.value })} />
          </FieldBlock>
          <SwitchFieldBlock label="Colour the folders inside it too" checked={open.includeDescendants} onChange={includeDescendants => colours.onUpdateExplorerColorRule(open.id, { includeDescendants })} />
        </DialogBlock>
      )}

      {picking && (
        <FolderPickDialogBlock
          title="Colour a folder"
          storageKey="ltm-folder-colour-recents"
          startAt={picking === 'open' ? open?.folderPath : undefined}
          onClose={() => setPicking(null)}
          onPick={(path) => {
            if (picking === 'open' && open) colours.onUpdateExplorerColorRule(open.id, { folderPath: path })
            else setOpenId(colours.onAddExplorerColorRule(path))
            setPicking(null)
          }}
        />
      )}
    </>
  )
}
