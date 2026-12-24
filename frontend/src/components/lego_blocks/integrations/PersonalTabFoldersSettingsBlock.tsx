import { useCallback, useEffect, useState } from 'react'
import { SettingsAddRowBlock, SettingsFoldRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import FolderPickDialogBlock from '@/components/lego_blocks/integrations/FolderPickDialogBlock'
import { declaredTabFoldersBlock, type TabDataFolderBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
import {
  TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH,
  changeTabFolderGrantsOrch,
  loadTabFolderGrantsOrch,
  tabFolderFoundOrch,
  tabFolderGrantsOrch,
  tabFolderGrantsProblemOrch,
} from '@/services/orchestrators/tabFolderGrantsOrch'

// Settings → Your tabs → a tab: the folders it may use, drawn by the app (not by the tab), so a
// folder is given only by the person. Its own folder and the ones its code names are listed as
// they are; the ones given here can be added, kept out of search, or taken back. Each says
// whether it is there now. One folded row on the page: most tabs keep to their own folder.

function FoundMarkBlock({ path, missing = 'Not found' }: { path: string; missing?: string }) {
  const [found, setFound] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    void tabFolderFoundOrch(path).then(value => { if (live) setFound(value) })
    return () => { live = false }
  }, [path])
  if (found === null) return null
  return found
    ? <span className="text-label text-muted-foreground">Found</span>
    : <span className={missing === 'Not found' ? 'text-label text-destructive-strong' : 'text-label text-muted-foreground'}>{missing}</span>
}

export default function PersonalTabFoldersSettingsBlock({ tabId }: { tabId: string }) {
  const [given, setGiven] = useState<TabDataFolderBlock[]>(() => tabFolderGrantsOrch(tabId))
  const [problem, setProblem] = useState<string | null>(() => tabFolderGrantsProblemOrch(tabId))
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(() => {
    setGiven(tabFolderGrantsOrch(tabId))
    setProblem(tabFolderGrantsProblemOrch(tabId))
  }, [tabId])

  useEffect(() => {
    void loadTabFolderGrantsOrch().then(refresh, (cause: unknown) => setError(`The folders given could not be read just now: ${cause instanceof Error ? cause.message : String(cause)}`))
    const onChange = () => refresh()
    window.addEventListener(TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH, onChange)
    return () => window.removeEventListener(TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH, onChange)
  }, [refresh])

  const save = async (change: (now: TabDataFolderBlock[]) => TabDataFolderBlock[]) => {
    setBusy(true)
    setError(null)
    try {
      await changeTabFolderGrantsOrch(tabId, change)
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
  const add = async (path: string) => {
    if (given.some(folder => folder.path === path) || declared.some(folder => folder.path === path)) {
      setError(`The tab already has ${path}.`)
      return
    }
    await save(now => [...now.filter(folder => folder.path !== path), { path, indexed: true }])
  }

  const count = 1 + declared.length + given.length
  return (
    <SettingsFoldRowBlock label="Folders it may use" description={problem ? 'Could not be read' : count === 1 ? 'Only its own' : `Its own, and ${count - 1} more`}>
      <SettingsRowBlock label={`personal-tabs/${tabId}`} description="Its own folder." inline control={<FoundMarkBlock path={`personal-tabs/${tabId}`} missing="Made at the first save" />} />
      {declared.map(folder => (
        <SettingsRowBlock
          key={`declared:${folder.path}`}
          label={folder.path}
          description={`Asked for by the tab${folder.indexed === false ? '. Kept out of search' : ''}.`}
          inline
          control={<FoundMarkBlock path={folder.path} />}
        />
      ))}
      {given.map(folder => (
        <SettingsRowBlock
          key={`given:${folder.path}`}
          label={folder.path}
          description={<>Given by you. <FoundMarkBlock path={folder.path} /></>}
          control={(
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-label text-muted-foreground">
                In search
                <Switch
                  checked={folder.indexed !== false}
                  disabled={busy}
                  aria-label={`Keep ${folder.path} in search`}
                  onCheckedChange={(checked) => { void save(now => now.map(item => (item.path === folder.path ? { ...item, indexed: checked } : item))) }}
                />
              </label>
              <Button type="button" variant="outline" disabled={busy} onClick={() => { void save(now => now.filter(item => item.path !== folder.path)) }}>
                Take back
              </Button>
            </div>
          )}
        />
      ))}
      <SettingsAddRowBlock label="Give it a folder" disabled={busy} onAdd={() => { setError(null); setPicking(true) }} />
      {error && <SettingsRowBlock label={<span className="text-destructive-strong">{error}</span>} />}
      {problem && (
        <SettingsRowBlock label="Could not read the folders given" description={`personal-tabs/_granted/${tabId}.json: ${problem}. The tab has none of them until the file is fixed or a folder is given again.`} />
      )}
      {picking && (
        <FolderPickDialogBlock
          title="Give it a folder"
          description="The tab can read, add and move files there. It deletes nothing."
          storageKey="ltm-tab-folder-recents"
          confirmLabel="Give this folder"
          onPick={(path) => { setPicking(false); void add(path) }}
          onClose={() => setPicking(false)}
        />
      )}
    </SettingsFoldRowBlock>
  )
}
