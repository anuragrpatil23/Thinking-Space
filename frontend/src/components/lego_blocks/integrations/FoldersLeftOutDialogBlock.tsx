import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { CheckboxBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { LoadingStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { getVaultFileIndexPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { fetchAllFolderChildrenBlock } from '@/services/lego_blocks/integrations/folderChildrenCacheBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import { foldersToTickBlock, waysOfFolderBlock, type FoldersLeftOutBlock } from '@/services/lego_blocks/units/foldersLeftOutBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { ancestorFoldersOfBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { readVaultUiPreferencesOrch, setFoldersLeftOutOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'

/** Two columns of ticks, under their two words. */
const TICKS = 'grid w-28 shrink-0 grid-cols-2 justify-items-center'

/** All the person's folders with two ticks each: whether it is shown, and whether search reads it. As many as one likes, saved at once. */
export default function FoldersLeftOutDialogBlock({ onClose }: { onClose: () => void }) {
  const [saved, setSaved] = useState<FoldersLeftOutBlock | null>(null)
  const [left, setLeft] = useState<FoldersLeftOutBlock>({ foldersHidden: [], foldersNotIndexed: [] })
  const [children, setChildren] = useState<ReadonlyMap<string, string[]>>(new Map())
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const [indexed, setIndexed] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const read = useCallback(async (folder: string) => {
    const names = await fetchAllFolderChildrenBlock(folder)
    setChildren(before => new Map(before).set(folder, names))
  }, [])
  useEffect(() => {
    void read('')
    void getVaultFileIndexPaths().then(paths => setIndexed([...new Set(paths.flatMap(path => ancestorFoldersOfBlock(path)))]), () => undefined)
    void readVaultUiPreferencesOrch().then(({ foldersHidden, foldersNotIndexed }) => {
      setSaved({ foldersHidden, foldersNotIndexed })
      setLeft({ foldersHidden, foldersNotIndexed })
      // The way down to each one left out stands open, so that it is in sight
      const way = new Set([...foldersHidden, ...foldersNotIndexed].flatMap(folder => ancestorFoldersOfBlock(`${folder}/x`).filter(one => one !== folder)))
      setOpen(way)
      for (const folder of way) void read(folder)
    })
  }, [read])

  const rows = useMemo(() => foldersToTickBlock({ children, open, indexed, left: saved, query }), [children, open, indexed, saved, query])
  const fold = (folder: string) => {
    if (!children.has(folder)) void read(folder)
    setOpen(before => { const next = new Set(before); if (!next.delete(folder)) next.add(folder); return next })
  }
  const tick = (list: keyof FoldersLeftOutBlock, folder: string, isIn: boolean) => {
    setLeft(now => ({ ...now, [list]: isIn ? now[list].filter(one => one !== folder) : [...now[list], folder] }))
  }
  const save = async () => {
    setIsSaving(true)
    try {
      await setFoldersLeftOutOrch(() => left)
      if (String(saved?.foldersNotIndexed) !== String(left.foldersNotIndexed)) requestAppBlock('sync')
      onClose()
    } catch (error) {
      setIsSaving(false)
      showTabErrorNoticeBlock('Could not save the folders left out', error)
    }
  }
  return (
    <DialogBlock
      title="Folders to show"
      description="Without Show, a folder is gone from the Explorer, search, the graph and folder pickers. Without Search, it is still shown but never read, which helps with large ones such as code. No file is moved or deleted."
      width={560}
      busy={isSaving}
      onClose={onClose}
      footer={(
        <>
          <Button type="button" variant="outline" disabled={isSaving} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={isSaving || !saved} onClick={() => { void save() }}>Save</Button>
        </>
      )}
    >
      <InputBlock value={query} onChange={event => setQuery(event.target.value)} placeholder="Find a folder" aria-label="Find a folder" />
      <div>
        <div className="flex items-center border-b border-border/60 pb-1.5 pr-1 text-label text-muted-foreground"><span className="flex-1 pl-2">Folder</span><span className={TICKS}><span>Show</span><span>Search</span></span></div>
        <div className="h-[44vh] overflow-y-auto overscroll-contain py-1 pr-1">
          {!saved || !children.has('') ? <LoadingStateBlock bare rows={6} label="Reading your folders" /> : rows.length === 0 ? <StateLineBlock kind="empty">No folder has that name.</StateLineBlock> : rows.map(({ path, name, depth, where, canOpen }) => {
            const { isShown, isSearched, isShownByParent, isSearchedByParent } = waysOfFolderBlock(left, path)
            const Icon = canOpen && open.has(path) ? APP_ICONS.folderOpen : APP_ICONS.folder
            return (
              <div key={path} className="ltm-touch-row flex items-center rounded-md hover:bg-muted/60" style={{ paddingLeft: depth * 14 }}>
                <button type="button" disabled={!canOpen} aria-expanded={canOpen ? open.has(path) : undefined} onClick={() => fold(path)} className="flex min-w-0 flex-1 items-center gap-1.5 px-1.5 py-1.5 text-left text-body text-foreground">
                  <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform', open.has(path) && 'rotate-90', !canOpen && 'invisible')} aria-hidden />
                  <Icon className="h-4 w-4 shrink-0 text-tone-blue-vivid" aria-hidden />
                  <span className={cn('truncate', !isShown && 'text-muted-foreground')}>{name}</span>
                  {where && <span className="min-w-0 truncate text-label text-muted-foreground">{where}</span>}
                </button>
                <span className={TICKS}>
                  <CheckboxBlock ariaLabel={`Show ${path}`} checked={isShown} disabled={!isShownByParent} onChange={isIn => tick('foldersHidden', path, isIn)} />
                  <CheckboxBlock ariaLabel={`Search in ${path}`} checked={isSearched} disabled={!isShown || !isSearchedByParent} onChange={isIn => tick('foldersNotIndexed', path, isIn)} />
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </DialogBlock>
  )
}
