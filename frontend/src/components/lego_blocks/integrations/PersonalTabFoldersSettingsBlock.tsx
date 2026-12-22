import { useCallback, useEffect, useState } from 'react'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import CascadingFolderPicker from '@/components/lego_blocks/integrations/CascadingFolderPickerBlock'
import { declaredTabFoldersBlock, type TabDataFolderBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
import {
  TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH,
  loadTabFolderGrantsOrch,
  saveTabFolderGrantsOrch,
  tabFolderFoundOrch,
  tabFolderGrantsOrch,
  tabFolderGrantsProblemOrch,
} from '@/services/orchestrators/tabFolderGrantsOrch'

// Settings → Your tabs → a tab: the folders it may use, drawn by the app (not by the tab), so a
// folder is given only by the person. Its own folder and the ones its code names are listed as
// they are; the ones given here can be added, kept out of search, or taken back. Each says
// whether it is in the vault now.

function FoundMarkBlock({ path, missing = 'Not found in the vault' }: { path: string; missing?: string }) {
  const [found, setFound] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    void tabFolderFoundOrch(path).then(value => { if (live) setFound(value) })
    return () => { live = false }
  }, [path])
  if (found === null) return null
  return found
    ? <span className="text-label text-muted-foreground">Found</span>
    : <span className={missing === 'Not found in the vault' ? 'text-label text-destructive-strong' : 'text-label text-muted-foreground'}>{missing}</span>
}

export default function PersonalTabFoldersSettingsBlock({ tabId }: { tabId: string }) {
  const [given, setGiven] = useState<TabDataFolderBlock[]>(() => tabFolderGrantsOrch(tabId))
  const [problem, setProblem] = useState<string | null>(() => tabFolderGrantsProblemOrch(tabId))
  const [picked, setPicked] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(() => {
    setGiven(tabFolderGrantsOrch(tabId))
    setProblem(tabFolderGrantsProblemOrch(tabId))
  }, [tabId])

  useEffect(() => {
    void loadTabFolderGrantsOrch().then(refresh)
    const onChange = () => refresh()
    window.addEventListener(TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH, onChange)
    return () => window.removeEventListener(TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH, onChange)
  }, [refresh])

  const save = async (next: TabDataFolderBlock[]) => {
    setBusy(true)
    setError(null)
    try {
      await saveTabFolderGrantsOrch(tabId, next)
      refresh()
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      return false
    } finally {
      setBusy(false)
    }
  }

  const declared = declaredTabFoldersBlock(tabId)
  const add = async () => {
    const path = picked.trim().replace(/\/+$/, '')
    if (!path) return
    if (given.some(folder => folder.path === path) || declared.some(folder => folder.path === path)) {
      setError(`The tab already has ${path}.`)
      return
    }
    if (await save([...given, { path, indexed: true }])) setPicked('')
  }

  return (
    <SettingsGroupBlock heading="Folders" scope="everywhere" description="Where this tab may read and keep files. Folders you give it here are kept in the vault, so every device has them.">
      <SettingsRowBlock label={`personal-tabs/${tabId}`} description="The tab's own folder." control={<FoundMarkBlock path={`personal-tabs/${tabId}`} missing="Made when the tab first saves" />} />
      {declared.map(folder => (
        <SettingsRowBlock
          key={`declared:${folder.path}`}
          label={folder.path}
          description={`Named by the tab${folder.indexed === false ? '; kept out of search' : ''}.`}
          control={<FoundMarkBlock path={folder.path} />}
        />
      ))}
      {given.map(folder => (
        <SettingsRowBlock
          key={`given:${folder.path}`}
          label={folder.path}
          description={<>Given here. <FoundMarkBlock path={folder.path} /></>}
          control={(
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-label text-muted-foreground">
                In search
                <Switch
                  checked={folder.indexed !== false}
                  disabled={busy}
                  aria-label={`Keep ${folder.path} in search`}
                  onCheckedChange={(checked) => { void save(given.map(item => (item.path === folder.path ? { ...item, indexed: checked } : item))) }}
                />
              </label>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { void save(given.filter(item => item.path !== folder.path)) }}>
                Take back
              </Button>
            </div>
          )}
        />
      ))}
      <SettingsRowBlock
        stacked
        label="Give it a folder"
        description="Pick a folder in the vault. The tab can read, add and move files there; nothing is deleted."
        control={(
          <div className="flex w-full flex-col gap-2">
            <CascadingFolderPicker storageKey="ltm-tab-folder-recents" previewLabel="Folder" onChange={(change) => setPicked(change.destinationPath)} />
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" disabled={busy || !picked} onClick={() => { void add() }}>
                Give {picked ? picked : 'the folder'}
              </Button>
              {error && <span className="text-label text-destructive-strong">{error}</span>}
            </div>
          </div>
        )}
      />
      {problem && (
        <SettingsRowBlock label="Could not read the folders given" description={`personal-tabs/_granted/${tabId}.json: ${problem}. The tab has none of them until the file is fixed or a folder is given again.`} />
      )}
    </SettingsGroupBlock>
  )
}
