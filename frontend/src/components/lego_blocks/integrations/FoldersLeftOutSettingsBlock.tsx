import { useEffect, useState } from 'react'
import FolderPickDialogBlock from '@/components/lego_blocks/integrations/FolderPickDialogBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { readVaultUiPreferencesOrch, setFoldersNotIndexedOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'

/** Settings ▸ Folder and sync: large folders kept beside the notes, such as code or archives, that nobody looks for here. */
export default function FoldersLeftOutSettingsBlock() {
  const [folders, setFolders] = useState<string[] | null>(null)
  const [showing, setShowing] = useState<'list' | 'picker' | null>(null)
  useEffect(() => { void readVaultUiPreferencesOrch().then(({ foldersNotIndexed }) => setFolders(foldersNotIndexed)) }, [])

  const save = async (next: string[]) => {
    const before = folders
    setFolders(next)
    try {
      setFolders(await setFoldersNotIndexedOrch(next))
      requestAppBlock('sync')
    } catch (error) {
      setFolders(before)
      showTabErrorNoticeBlock('Could not save the folders left out', error)
    }
  }
  if (!folders) return null
  return (
    <>
      <SettingsGroupBlock>
        <SettingsOpenRowBlock
          label="Folders left out of search"
          description={folders.length === 0 ? 'Large folders you keep here but never look in, such as code or archives' : folders.length === 1 ? folders[0] : `${folders[0]} and ${folders.length - 1} more`}
          onOpen={() => setShowing('list')}
        />
      </SettingsGroupBlock>
      {showing === 'list' && (
        <DialogBlock
          title="Folders left out of search"
          description="What is in them is not found by search and is not in links or the graph. The files stay where they are, and you can open them as before."
          width={520}
          onClose={() => setShowing(null)}
          footer={<Button type="button" onClick={() => setShowing(null)}>Done</Button>}
        >
          <SettingsGroupBlock>
            {folders.map(folder => (
              <SettingsRowBlock key={folder} inline label={<span className="block break-all">{folder}</span>} control={<Button type="button" variant="outline" destructive onClick={() => { void save(folders.filter(entry => entry !== folder)) }}>Remove</Button>} />
            ))}
            <SettingsAddRowBlock label="Leave out a folder" onAdd={() => setShowing('picker')} />
          </SettingsGroupBlock>
        </DialogBlock>
      )}
      {showing === 'picker' && (
        <FolderPickDialogBlock
          title="Leave out a folder"
          storageKey="ltm-not-indexed-folder-recents"
          confirmLabel="Leave out"
          onClose={() => setShowing('list')}
          onPick={(path) => { if (!folders.includes(path)) void save([...folders, path]); setShowing('list') }}
        />
      )}
    </>
  )
}
