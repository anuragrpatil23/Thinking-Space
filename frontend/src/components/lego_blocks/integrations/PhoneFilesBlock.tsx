import { HiddenFoldersLineBlock } from '@/components/lego_blocks/units/ui/HiddenFoldersLineBlock'
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FileText } from 'lucide-react'
import { useExplorerFoldersBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFoldersBlock'
import { useLatestNotesBlock } from '@/components/lego_blocks/hooks/shared/useLatestNotesBlock'
import { useMoreOnScrollBlock } from '@/components/lego_blocks/hooks/shared/useMoreOnScrollBlock'
import { usePhoneFileGroupsBlock, usePhoneFolderFactsBlock } from '@/components/lego_blocks/hooks/shared/usePhoneFileListBlock'
import { usePhoneFileKeysBlock } from '@/components/lego_blocks/hooks/shared/usePhoneFileKeysBlock'
import type { PhoneFilesPlaceBlock } from '@/components/lego_blocks/hooks/shared/usePhoneFilesPlaceBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { onVaultIndexChangedBlock } from '@/services/lego_blocks/units/vaultIndexChangedBlock'
import { usePhoneRowActionsBlock } from '@/components/lego_blocks/hooks/shared/usePhoneRowActionsBlock'
import { FILES_PLACE_NAME_BLOCK } from '@/services/lego_blocks/units/appNameBlock'
import PhoneFilesHeaderBlock from '@/components/lego_blocks/integrations/PhoneFilesHeaderBlock'
import PhoneFilesSearchBlock from '@/components/lego_blocks/integrations/PhoneFilesSearchBlock'
import LatelyListBlock from '@/components/lego_blocks/units/LatelyListBlock'
import { PhoneAiFileRowBlock, PhoneFileRowBlock, PhoneFolderRowBlock } from '@/components/lego_blocks/units/PhoneFileRowBlock'
import { phoneFilesMenuEntriesBlock } from '@/components/lego_blocks/units/phoneFilesMenuBlock'
import { PhoneListGroupBlock, PhoneListSectionHeaderBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import { getLeafName, joinPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import type { FolderEntries, NodeState, VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { EmptyStateBlock, ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import type { PhoneFileGroupBlock } from '@/services/lego_blocks/units/phoneFileWordsBlock'

const FoldersLeftOutDialogBlock = lazy(() => import('@/components/lego_blocks/integrations/FoldersLeftOutDialogBlock'))

/** Drawn at first, and again each time the end comes near: a folder can hold thousands. */
const FILES_AT_ONCE = 80
/** How long a folder may take to be listed before it is shown still empty. */
const LISTED_WITHIN_MS = 250
const TOP = FILES_PLACE_NAME_BLOCK
const NO_WORDS: readonly string[] = []

/** As many of the last notes as leave the folders in view: six on the largest phone, four on the smallest. */
const latelyCount = () => (window.innerHeight >= 900 ? 6 : window.innerHeight >= 700 ? 5 : 4)

function firstOfGroups(groups: PhoneFileGroupBlock[], count: number): PhoneFileGroupBlock[] {
  let left = count
  return groups.flatMap((group) => {
    const paths = group.paths.slice(0, Math.max(0, left))
    left -= paths.length
    return paths.length > 0 ? [{ ...group, paths }] : []
  })
}

/** A folder's folders, each with the folders in it below when it is folded open, as deep as one likes. */
function foldersShown(folder: string, getNode: (path: string) => NodeState, unfolded: ReadonlySet<string>, depth = 0): { path: string; depth: number }[] {
  return getNode(folder).folders.flatMap((name) => {
    const path = joinPath(folder, name)
    return [{ path, depth }, ...(unfolded.has(path) ? foldersShown(path, getNode, unfolded, depth + 1) : [])]
  })
}

/**
 * The iPhone's files, as Notes and Files have them: one folder at a time, its folders first, then what is in
 * it, the newest first, each with when it was changed and how it begins. At the top stand the last notes of
 * the whole vault. A folder's name goes into it; its arrow folds it open in place.
 */
export default function PhoneFilesBlock({ place, actions, loadEntries, onOpenFile }: {
  place: PhoneFilesPlaceBlock
  /** What the rows and menus can do: the same as the explorer's. */
  actions: Partial<VaultExplorerBlockProps>
  loadEntries: (path: string) => Promise<FolderEntries>
  onOpenFile: (path: string) => void
}) {
  const { folder, cameFrom, unfolded, setUnfolded } = place
  const { nodes, getNode, loadPath } = useExplorerFoldersBlock(loadEntries, true)
  const node = getNode(folder)
  const { groups, lines } = usePhoneFileGroupsBlock(folder, node)
  const facts = usePhoneFolderFactsBlock()
  const lately = useLatestNotesBlock(useMemo(latelyCount, []), true)
  const [query, setQuery] = useState('')
  const [choosingFolders, setChoosingFolders] = useState(false)
  useEffect(() => { setQuery('') }, [folder])

  const openSet = useMemo(() => new Set(unfolded), [unfolded])
  const folders = useMemo(() => foldersShown(folder, getNode, openSet), [folder, getNode, openSet])
  useEffect(() => {
    for (const path of [folder, ...folders.filter(shown => openSet.has(shown.path)).map(shown => shown.path)]) {
      const { loaded, loading, error } = getNode(path)
      if (!loaded && !loading && !error) void loadPath(path)
    }
  }, [folder, folders, getNode, loadPath, openSet])

  // A note written from here, or one that a sync brought: the index knows, and the folder is listed again
  const inFront = useRouteActivityListenerBlock((active) => { if (active) void loadPath(folder, true) })
  useEffect(() => onVaultIndexChangedBlock(() => { if (inFront.current) void loadPath(folder, true) }), [folder, inFront, loadPath])

  const { rowProps, menu, runContextAction } = usePhoneRowActionsBlock({ actions, nodes, loadPath, reread: () => { void loadPath(folder, true) }, setUnfolded })

  /* Each folder keeps where it was scrolled to, for the way back. */
  const scroller = useRef<HTMLDivElement | null>(null)
  const scrolledTo = useRef(new Map<string, number>())
  useLayoutEffect(() => { if (scroller.current) scroller.current.scrollTop = scrolledTo.current.get(folder) ?? 0 }, [folder])

  const enter = async (path: string) => {
    // Listed first, so that the folder slides in with what is in it
    await Promise.race([loadPath(path), new Promise(resolve => window.setTimeout(resolve, LISTED_WITHIN_MS))])
    scrolledTo.current.delete(path)
    await place.enter(path)
  }
  const fold = (path: string) => setUnfolded(was => (was.includes(path) ? was.filter(one => one !== path) : [...was, path]))
  const holdsFolders = (path: string) => facts?.withFolders.has(path) || getNode(path).folders.length > 0

  // A note of the top folder stands in the list too, and its name is typed there
  const latelyRow = (path: string) => (path.includes('/') ? rowProps(path, 'file') : { ...rowProps(path, 'file'), rename: null })

  const { count, endRef, showAll } = useMoreOnScrollBlock(folder, FILES_AT_ONCE)
  const drawn = useMemo(() => firstOfGroups(groups ?? [], count), [count, groups])
  const fileCount = node.files.length
  const isTop = folder === ''
  const onKeyDown = usePhoneFileKeysBlock({ listRef: scroller, folder, isListed: node.loaded, onFold: fold, onOut: cameFrom === null ? null : () => { void place.back() }, onShowAll: count < fileCount ? showAll : null })
  const title = isTop ? TOP : getLeafName(folder)
  const isSearching = !isTop && query.trim() !== ''
  const isEmpty = node.loaded && folders.length === 0 && fileCount === 0

  return (
    <div
      ref={scroller}
      onKeyDown={onKeyDown}
      onScroll={(event) => { scrolledTo.current.set(folder, event.currentTarget.scrollTop) }}
      className="h-full min-h-0 overflow-auto bg-background pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]"
      data-ltm-phone-files={folder}
    >
      <PhoneFilesHeaderBlock
        key={folder}
        title={title}
        cameFrom={cameFrom === null ? null : getLeafName(cameFrom) || TOP}
        onBack={() => { void place.back() }}
        onNewNote={() => { void place.writeHere() }}
        entries={phoneFilesMenuEntriesBlock({ folder, actions, run: runContextAction, onFoldAll: unfolded.length > 0 ? () => setUnfolded(() => []) : undefined, setWholeTree: place.setWholeTree, onChooseFolders: () => setChoosingFolders(true) })}
        search={isTop || isEmpty ? null : { query, onChange: setQuery }}
      />
      {isSearching ? (
        <PhoneFilesSearchBlock {...{ folder, query, rowProps, onOpenFile }} countOf={path => facts?.counts.get(path) ?? null} onEnter={(path) => { void enter(path) }} />
      ) : node.error && (!node.loaded || isEmpty) ? (
        <ErrorStateBlock compact title="This folder could not be read" description={node.error} onRetry={() => { void loadPath(folder, true) }} />
      ) : !node.loaded ? (
        <LoadingStateBlock bare rows={8} label="Reading your files" />
      ) : (
        <>
          {isTop && lately && <LatelyListBlock notes={lately} rowProps={latelyRow} onOpenFile={onOpenFile} />}
          {folders.length > 0 && (
            <>
              {isTop && <PhoneListSectionHeaderBlock>Folders</PhoneListSectionHeaderBlock>}
              <PhoneListGroupBlock>
                {folders.map(({ path, depth }) => (
                  <PhoneFolderRowBlock
                    key={path} {...rowProps(path, 'folder')} depth={depth} tokens={NO_WORDS}
                    count={facts?.counts.get(path) ?? null} // no 0: it may hold files that are no notes, which are not counted
                    isOpen={openSet.has(path)}
                    onEnter={() => { void enter(path) }}
                    onFold={holdsFolders(path) ? () => fold(path) : undefined}
                  />
                ))}
              </PhoneListGroupBlock>
            </>
          )}
          {drawn.map(({ heading, paths, isForAi }, at) => (
            <div key={heading ?? `none-${at}`}>
              {heading ? <PhoneListSectionHeaderBlock>{heading}</PhoneListSectionHeaderBlock> : <div className="h-5" />}
              <PhoneListGroupBlock>
                {paths.map(path => (isForAi
                  ? <PhoneAiFileRowBlock key={path} {...rowProps(path, 'file')} changedAt={lines.get(path)?.changedAt} onOpen={() => onOpenFile(path)} />
                  : <PhoneFileRowBlock key={path} {...rowProps(path, 'file')} line={lines.get(path) ?? null} tokens={NO_WORDS} onOpen={() => onOpenFile(path)} />))}
              </PhoneListGroupBlock>
            </div>
          ))}
          {groups && count < fileCount && <div ref={endRef} aria-hidden="true" className="h-px" />}
          {isTop && <HiddenFoldersLineBlock className="mt-3 px-5 text-body" />}
          {isEmpty && (
            <EmptyStateBlock
              fill icon={FileText} title={isTop ? 'No notes yet' : 'Nothing in this folder yet'}
              action={{ label: isTop ? 'Write your first note' : 'New note', onClick: () => { void place.writeHere() } }}
            />
          )}
        </>
      )}
      {menu}
      {choosingFolders && <Suspense fallback={null}><FoldersLeftOutDialogBlock onClose={() => setChoosingFolders(false)} /></Suspense>}
    </div>
  )
}
