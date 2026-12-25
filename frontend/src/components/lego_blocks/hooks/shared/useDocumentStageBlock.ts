import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { leaveToWhereCameFromBlock } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { feedAddressBlock } from '@/services/lego_blocks/units/feedAddressBlock'
import {
  isSameOrInsideBlock,
  mountDocumentBlock,
  moveMountedDocumentsBlock,
  unmountDocumentsBlock,
  type MountedDocumentBlock,
} from '@/services/lego_blocks/units/mountedDocumentsBlock'
import {
  popNativeNavigationBlock,
  pushNativeNavigationBlock,
  pushNativeWithForwardBlock,
  setNativeNavigationStackBlock,
} from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'
import { onFileDeletedBlock, onFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

const STAGE_ROUTE = '/thinking-space'
const FILE_QUERY_PARAM = 'file'
const NOTEBOOK_QUERY_PARAM = 'notebook'
const RULED_NOTEBOOK_QUERY_PARAM = 'ruledNotebook'
// Old addresses of the Feed, `?rss=<itemId>` for an article and `?feeds=1` for the list: both go to its own page.
const RSS_ITEM_QUERY_PARAM = 'rss'
const RSS_PANEL_QUERY_PARAM = 'feeds'

/** What the stage shows. A ruled notebook is drawn before a notebook, and that before a file. */
interface Shown {
  file: string | null
  /** A folder read as one notebook. */
  notebook: string | null
  /** A note read as a ruled notebook. */
  ruledNotebook: string | null
}

/** The iPhone's steps when the list has none of its own. */
const LIST_ALONE = () => [STAGE_ROUTE]

const NOTHING: Shown = { file: null, notebook: null, ruledNotebook: null }

function readShown(params: URLSearchParams): Shown {
  const read = (key: string) => params.get(key)?.trim() || null
  return { file: read(FILE_QUERY_PARAM), notebook: read(NOTEBOOK_QUERY_PARAM), ruledNotebook: read(RULED_NOTEBOOK_QUERY_PARAM) }
}

function readRouteParams(route: string): URLSearchParams {
  try {
    return new URL(route.startsWith('/') ? route : `/${route}`, 'https://ltm.local').searchParams
  } catch {
    return new URLSearchParams()
  }
}

/** The Feed has its own page: old links to it, or to an article, go there. */
function useOldFeedAddress(params: URLSearchParams) {
  const navigate = useNavigate()
  const item = params.get(RSS_ITEM_QUERY_PARAM)?.trim() || null
  const panel = params.get(RSS_PANEL_QUERY_PARAM)?.trim() || null
  useEffect(() => {
    if (!item && !panel) return
    navigate(feedAddressBlock(item), { replace: true })
  }, [navigate, item, panel])
}

/** Runs a change as a step of the iPhone's navigation, so it slides in and Back undoes it. Elsewhere, just runs it. */
function usePhonePush(onPhone: boolean, steps: () => string[]) {
  return useCallback((change: () => void) => {
    if (!(isCapacitorNative() && onPhone)) {
      change()
      return
    }
    void (async () => {
      try {
        await setNativeNavigationStackBlock(steps())
        await pushNativeWithForwardBlock(STAGE_ROUTE, change)
      } catch (err) {
        console.warn('[ThinkingSpace] native push failed, falling back', err)
        change()
      }
    })()
  }, [onPhone, steps])
}

const sameShown = (one: Shown, other: Shown) => one.file === other.file && one.notebook === other.notebook && one.ruledNotebook === other.ruledNotebook

/** A file or folder was renamed or moved, from the list, its own page or another tab: what is open follows at once. */
function useFollowMoves({ shown, isInFront, show, setShown, setDocuments }: {
  shown: Shown
  /** The window's address is this stage's, and not that of the tab it stands behind. */
  isInFront: boolean
  show: (next: Shown) => void
  setShown: (next: Shown) => void
  setDocuments: Dispatch<SetStateAction<MountedDocumentBlock[]>>
}) {
  const followRef = useRef((_from: string, _to: string, _edited: string[]) => {})
  followRef.current = (fromPath, toPath, edited) => {
    setDocuments(prev => moveMountedDocumentsBlock(prev, fromPath, toPath, edited))
    const follow = (path: string | null) => path && remapPathAfterMoveBlock(path, fromPath, toPath)
    const next = { file: follow(shown.file), notebook: follow(shown.notebook), ruledNotebook: follow(shown.ruledNotebook) }
    if (sameShown(next, shown)) return
    // Behind another tab its own address follows by itself (useWorkspaceTabsOrch).
    if (isInFront) show(next)
    else setShown(next)
  }
  useEffect(() => onFileMovedBlock((from, to, edited) => followRef.current(from, to, edited)), [])
}

/** A file or folder was deleted, from the list or from the menu of the note itself: what was open of it closes. */
function useCloseDeleted({ shown, isInFront, show, setShown, setDocuments, closeOnPhone }: Parameters<typeof useFollowMoves>[0] & {
  /** The iPhone's way back to the list, which empties the stage itself. */
  closeOnPhone: (() => void) | null
}) {
  const closeRef = useRef((_path: string) => {})
  closeRef.current = (path) => {
    const isShown = shown.file !== null && isSameOrInsideBlock(shown.file, path)
    if (isShown && isInFront && closeOnPhone) {
      closeOnPhone()
      return
    }
    setDocuments(prev => unmountDocumentsBlock(prev, path))
    if (!isShown) return
    if (isInFront) show(NOTHING)
    else setShown(NOTHING)
  }
  useEffect(() => onFileDeletedBlock(path => closeRef.current(path)), [])
}

/**
 * What stands open in Thinking Space's document stage, and the address that
 * says so: a file, a folder read as a notebook, or a note read as a ruled
 * notebook. The address leads (Back, a link and a tab's own route all move the
 * stage), and everything opened here writes itself into it.
 *
 * On the iPhone the list and the stage are two screens: opening from the list
 * is a native push, and closing a pop (`onPhone`).
 */
export function useDocumentStageBlock({ onPhone, phoneSteps = LIST_ALONE, routeOverride }: {
  onPhone: boolean
  /** The iPhone's steps up to the list as it is now: one, and one more for each folder gone into. */
  phoneSteps?: () => string[]
  /** The address of a workspace tab that may stand behind another one; else the window's own. */
  routeOverride?: string
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const { pathname } = useLocation()
  const params = routeOverride === undefined ? searchParams : readRouteParams(routeOverride)
  const { file: routeFile, notebook: routeNotebook, ruledNotebook: routeRuledNotebook } = readShown(params)

  const [shown, setShown] = useState<Shown>({ file: routeFile, notebook: routeNotebook, ruledNotebook: routeRuledNotebook })
  const [documents, setDocuments] = useState<MountedDocumentBlock[]>(
    () => (routeFile ? mountDocumentBlock([], routeFile, 'view') : []),
  )

  // Only when the address itself changes. It changes a moment after something
  // is opened here, and until then the old address must not bring back what was
  // just closed, renamed or deleted.
  useEffect(() => {
    if (routeFile) setDocuments(prev => mountDocumentBlock(prev, routeFile, 'view'))
    setShown(prev => (
      prev.file === routeFile && prev.notebook === routeNotebook && prev.ruledNotebook === routeRuledNotebook
        ? prev
        : { file: routeFile, notebook: routeNotebook, ruledNotebook: routeRuledNotebook }
    ))
  }, [routeFile, routeNotebook, routeRuledNotebook])

  useOldFeedAddress(params)

  const show = useCallback((next: Shown) => {
    setShown(next)
    setSearchParams((prev) => {
      const address = new URLSearchParams(prev)
      const write = (key: string, value: string | null) => (value ? address.set(key, value) : address.delete(key))
      write(FILE_QUERY_PARAM, next.file)
      write(NOTEBOOK_QUERY_PARAM, next.notebook)
      write(RULED_NOTEBOOK_QUERY_PARAM, next.ruledNotebook)
      return address
    }, { replace: true })
  }, [setSearchParams])

  /** Shows a file in place; it stays loaded for a while after another one is opened. */
  const openFile = useCallback((path: string, initialMode: MountedDocumentBlock['initialMode'] = 'view') => {
    setDocuments(prev => mountDocumentBlock(prev, path, initialMode))
    show({ ...NOTHING, file: path })
  }, [show])

  /** Shows `next` with no file left loaded: a notebook, or the empty stage. */
  const replaceAll = useCallback((next: Shown) => {
    setDocuments([])
    show(next)
  }, [show])
  const closeAll = useCallback(() => replaceAll(NOTHING), [replaceAll])

  const pushOnPhone = usePhonePush(onPhone, phoneSteps)
  const openNotebook = useCallback((folderPath: string) => {
    pushOnPhone(() => replaceAll({ ...NOTHING, notebook: folderPath }))
  }, [pushOnPhone, replaceAll])

  const openRuledNotebook = useCallback((filePath: string) => {
    pushOnPhone(() => replaceAll({ ...NOTHING, ruledNotebook: filePath }))
  }, [pushOnPhone, replaceAll])

  /** A file pressed in the list. On the iPhone it is pushed by its address, so the phone's stack can return to it. */
  const openFileFromList = useCallback((path: string) => {
    if (!(isCapacitorNative() && onPhone)) {
      openFile(path)
      return
    }
    void (async () => {
      try {
        // Awaited, and first: the phone's stack must be the list's steps and the file once the
        // push lands. Its count is what the back swipe and the chevron check,
        // and the bridge may otherwise set the stack after the push. The short
        // wait is not seen: a picture of the page already covers the screen.
        await setNativeNavigationStackBlock(phoneSteps())
        await pushNativeNavigationBlock(`${STAGE_ROUTE}?${FILE_QUERY_PARAM}=${encodeURIComponent(path)}`)
      } catch (err) {
        console.warn('[ThinkingSpace] pushNativeNavigation failed, falling back to inline', err)
        openFile(path)
      }
    })()
  }, [onPhone, openFile, phoneSteps])

  /** A file just made. On the iPhone it slides in over the list, and Back returns there. */
  const nothingShown = !shown.file && !shown.notebook && !shown.ruledNotebook
  const openMade = useCallback((path: string, initialMode?: MountedDocumentBlock['initialMode']) => {
    if (nothingShown) pushOnPhone(() => openFile(path, initialMode))
    else openFile(path, initialMode)
  }, [nothingShown, openFile, pushOnPhone])

  const closeFile = useCallback(() => {
    if (!(isCapacitorNative() && onPhone)) {
      closeAll()
      return
    }
    // The pop slides the file away, then asks for the list's address, which empties the stage.
    void popNativeNavigationBlock().catch((err) => {
      console.warn('[ThinkingSpace] popNativeNavigation failed, falling back to instant close', err)
      closeAll()
    })
  }, [closeAll, onPhone])

  // The iPhone's back chevron and edge swipe close what is on top. The address
  // is the phone's to change here, but for a file opened from another page (Reading, the search): that is gone back to.
  useNativeBackHandlerBlock({
    active: onPhone && Boolean(shown.file || shown.notebook || shown.ruledNotebook),
    route: STAGE_ROUTE,
    steps: () => phoneSteps().length,
    onBack: () => {
      if (shown.ruledNotebook) setShown({ ...shown, ruledNotebook: null })
      else if (shown.notebook) setShown({ ...shown, notebook: null })
      else if (shown.file) {
        setShown({ ...shown, file: null })
        setDocuments([])
        if (leaveToWhereCameFromBlock()) return false
      }
    },
  })

  const isInFront = pathname === STAGE_ROUTE && sameShown(readShown(searchParams), shown)
  useFollowMoves({ shown, isInFront, show, setShown, setDocuments })

  useCloseDeleted({ shown, isInFront, show, setShown, setDocuments, closeOnPhone: isCapacitorNative() && onPhone ? closeFile : null })

  return {
    ...shown,
    /** The files kept loaded; the one shown is `file`. */
    documents,
    openFile,
    openFileFromList,
    openMade,
    openNotebook,
    openRuledNotebook,
    closeFile,
    closeAll,
  }
}
