import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  ensureMarkdownFenceRenderersBlock,
} from '@/services/lego_blocks/units/markdownFenceRendererBlock'
import { Loader2 } from 'lucide-react'
import type { SaveStatusKindBlock } from '@/services/lego_blocks/units/saveLocationBlock'
import {
  MarkdownDocumentConflictError,
  readMarkdownDocument,
  saveMarkdownDocument,
} from '@/services/orchestrators/markdownDocumentsOrch'
import {
  parseExcalidrawSceneRawBlock,
  type ParsedExcalidrawScene,
} from '@/services/lego_blocks/units/excalidrawSceneReadBlock'
import {
  excalidrawSaveGuardBlock,
  excalidrawTextCharsBlock,
  type ExcalidrawSaveTriggerBlock,
} from '@/services/lego_blocks/units/excalidrawSaveGuardBlock'
import { useExcalidrawDraftJournalBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawDraftJournalBlock'
import {
  applyExcalidrawDeltaBlock,
  type ExcalidrawElementLikeBlock,
  type ExcalidrawSceneDeltaBlock,
} from '@/services/lego_blocks/units/excalidrawSceneDeltaBlock'
import {
  readAllDraftsBlock,
  resolveDraftBlock,
} from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import type { EditorTypographyProfileBlock } from '@/components/lego_blocks/units/iaTypographyProfileBlock'
import { useNativeChromeImmersionBlock } from '@/components/lego_blocks/hooks/shared/useNativeChromeImmersionBlock'
import { buildObsidianOpenUrl } from '@/services/lego_blocks/integrations/obsidianLinkBlock'
import {
  getAbsolutePathForClipboardOrch,
  getOpenInSystemLabelOrch,
  openFileInNewTabOrch,
  openFileInNewWindowOrch,
  openVaultPathWithDefaultAppOrch,
  openVaultPathInSystemOrch,
  renameVaultPathOrch,
} from '@/services/orchestrators/fileSystemOrch'
import { normalizeVaultRelPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import UrlDocumentBlock from '@/components/lego_blocks/integrations/UrlDocumentBlock'
import { isUrlShortcutPathBlock } from '@/services/lego_blocks/units/urlShortcutBlock'
import { textReadingSourceOrch } from '@/services/orchestrators/readingMarksOrch'
import { useHeaderPeekBlock } from '@/components/lego_blocks/hooks/shared/useHeaderPeekBlock'
import { isEpubDocumentPathBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import GoogleDocDocumentBlock from '@/components/lego_blocks/integrations/GoogleDocDocumentBlock'
import HtmlDocumentBlock from '@/components/lego_blocks/integrations/HtmlDocumentBlock'
import MarkdownMiniNavBlock from '@/components/lego_blocks/integrations/MarkdownMiniNavBlock'
import {
  preloadMarkdownRichEditorBlock,
  type MarkdownRichEditorBlockHandle,
} from '@/components/lego_blocks/integrations/MarkdownRichEditorLazyBlock'
import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'
import { editorLanguageKindBlock } from '@/components/lego_blocks/units/editorLanguageKindBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'
import { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { resolveFrontmatterDatesBlock } from '@/services/lego_blocks/units/frontmatterDatesBlock'
import { cn } from '@/lib/utils'
import { useScrollMemoryBlock } from '@/components/lego_blocks/hooks/useScrollMemoryBlock'
import { parseTabRoute } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import {
  readMarkdownEditorSettingsBlock,
  type MarkdownEditorSettingsBlock,
} from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { STORAGE_KEYS, getStorageItem } from '@/services/orchestrators/storageOrch'
import {
  addGlobalSyncRefreshListenerBlock,
  dispatchGlobalSyncRefreshBlock,
} from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { subscribeExternalVaultChangesBlock } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
import { type StewardMetadataSuggestion } from '@/services/orchestrators/stewardMetadataOrch'
import {
  DEFERRED_RENDER_CHARS,
  buildFrontmatterMetaState,
  formatUnixTimestampForMeta,
  formatBytes,
  frontmatterSourceBlock,
  frontmatterObjectToBlock,
  parseFrontmatterObject,
  scheduleDeferredWork,
  splitFrontmatter,
  stripFrontmatter,
  type MarkdownMeta,
  yamlTextToFrontmatterBlock,
  yieldToNextFrame,
} from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import { readMemorizedSessions } from '@/services/lego_blocks/units/memorizedSessionsBlock'
import NoteFindBarBlock from '@/components/lego_blocks/units/NoteFindBarBlock'
import { useNoteFindInViewBlock } from '@/components/lego_blocks/hooks/units/useNoteFindInViewBlock'
import {
  getSearchHighlightWordsBlock,
  literalFindQueryBlock,
  onSearchHighlightWordsBlock,
  setSearchHighlightQueryBlock,
  wordsFindQueryBlock,
} from '@/services/lego_blocks/units/searchHighlightTermsBlock'
import { useSessionTelemetryBlock } from '@/components/lego_blocks/hooks/units/useSessionTelemetryBlock'
import { isTableDocumentPathBlock } from '@/services/lego_blocks/units/tableDocumentPathBlock'
import { isPdfDocumentPathBlock } from '@/services/lego_blocks/units/pdfDocumentPathBlock'
import { isGoogleDocDocumentPathBlock } from '@/services/lego_blocks/units/googleDocDocumentPathBlock'
import { isImageDocumentPathBlock } from '@/services/lego_blocks/units/imageDocumentPathBlock'
import { isExcalidrawPathBlock } from '@/services/lego_blocks/units/excalidrawPathBlock'
import { claimPageTopInsetBlock } from '@/services/lego_blocks/units/pageTopInsetBlock'
import { isHtmlDocumentPathBlock } from '@/services/lego_blocks/units/htmlDocumentPathBlock'
import { isExternalDocumentPathBlock } from '@/services/lego_blocks/units/externalDocumentPathBlock'
import { isLinkedCodeDocumentPathBlock, isLinkedDocumentPathBlock, linkedDocumentBreadcrumbBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useScreenWakeLockBlock } from '@/components/lego_blocks/hooks/useScreenWakeLockBlock'
import {
  useReadingAttentionBlock,
  type CanvasSamplersBlock,
} from '@/components/lego_blocks/hooks/shared/useReadingAttentionBlock'
import {
  clearExcalidrawCrashMarkerBlock,
  excalidrawMarkerActionBlock,
  markExcalidrawCrashStageBlock,
} from '@/services/lego_blocks/units/excalidrawCrashMarkerBlock'
import {
  parseMarkdownTableOfContentsBlock,
  type MarkdownTableOfContentsItemBlock,
} from '@/services/lego_blocks/units/markdownTableOfContentsBlock'
import {
  buildMarkdownSectionRowsBlock,
  shouldNumberMarkdownHeadingsBlock,
  tagMarkdownHeadingElementsBlock,
} from '@/services/lego_blocks/units/markdownSectionOutlineBlock'
import { UnsupportedFileDocumentRuntimeBlock } from '@/components/lego_blocks/integrations/UnsupportedFileDocumentRuntimeBlock'
import { ImageDocumentRuntimeBlock } from '@/components/lego_blocks/integrations/ImageDocumentRuntimeBlock'
import { ReaderDocumentRuntimeBlock } from '@/components/lego_blocks/integrations/ReaderDocumentRuntimeBlock'
import MarkdownDocumentEditPaneBlock from '@/components/lego_blocks/integrations/MarkdownDocumentEditPaneBlock'
import ExcalidrawImmersiveEditBlock from '@/components/lego_blocks/integrations/ExcalidrawImmersiveEditBlock'
import MarkdownDocumentHeaderBlock from '@/components/lego_blocks/integrations/MarkdownDocumentHeaderBlock'
import { ExcalidrawDocumentBlock, ExcalidrawDocumentLazyBlock } from '@/components/lego_blocks/integrations/ExcalidrawDocumentLoaderBlock'
import MarkdownDocumentViewPaneBlock from '@/components/lego_blocks/integrations/MarkdownDocumentViewPaneBlock'
import { useMarkdownViewRenderingBlock } from '@/components/lego_blocks/hooks/shared/useMarkdownViewRenderingBlock'

/* Opening a note must not load the machinery of every other kind of file
   (docs/reference/blocks/document-viewer-and-saving.md): each kind arrives when a file of
   that kind is opened, and the rich editor once the first note has settled. */
const CodeDocumentViewBlock = preloadableLazyBlock(() => import('@/components/lego_blocks/integrations/CodeDocumentViewBlock'))
const TableDocumentBlock = preloadableLazyBlock(() => import('@/components/lego_blocks/integrations/TableDocumentBlock'))

/* The spinner the whole viewer shows while it loads (MarkdownDocumentLazyBlock),
   for a kind whose own code is still on its way. */
function DocumentKindLoadingBlock({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-center bg-background', className)}>
      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
  )
}


export type MarkdownViewerMode = 'view' | 'edit'

export interface MarkdownDocumentBlockProps {
  path: string
  /** 'focus' edits with New Note's writing surface: its typography, and the
   *  phone keyboard inset. Used when a sheet is opened for writing. */
  typographyProfile?: EditorTypographyProfileBlock
  active?: boolean
  /** Whether time on this document counts as reading. Opt-in, because this
   *  block also renders inside canvas tiles, memory-file lists and previews —
   *  all of which mount with `active` and would each accrue attention in
   *  parallel for documents nobody is reading. Only real reading surfaces
   *  (the workspace, the slide-over viewer) pass true. */
  countsAsReading?: boolean
  initialMode?: MarkdownViewerMode
  onSaved?: (result: { output_path: string; revision_path: string | null }) => void
  onOpenPath?: (path: string) => void
  onOpenPathForEdit?: (path: string) => void
  onOpenAsNotebook?: (path: string) => void
  onClose?: () => void
  showCloseButton?: boolean
  /** An open sidebar sits directly to the left. An HTML page, which otherwise
   *  runs to the pane's edges, then keeps its left gutter so the two surfaces
   *  don't touch. */
  besideSidebar?: boolean
  className?: string
  topBarHidden?: boolean
}

interface MarkdownEditBaselineState {
  content: string
}

const SUPPORTED_TEXT_EXTENSIONS_BLOCK = new Set([
  'md', 'markdown', 'txt', 'text', 'json', 'jsonl', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env',
  'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'cmd',
  'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'java', 'kt', 'kts', 'go', 'rs',
  'c', 'cc', 'cpp', 'cxx', 'h', 'hpp', 'cs', 'swift', 'rb', 'php', 'scala', 'lua', 'r',
  'sql', 'graphql', 'gql', 'html', 'htm', 'css', 'scss', 'sass', 'less', 'xml', 'svg', 'tex',
  'log', 'out', 'err', 'rst', 'slurm', 'lsf', 'ipynb', 'csv', 'tsv', 'lean',
])

function isUnsupportedFilePathBlock(path: string): boolean {
  const filename = path.split('/').pop()?.toLowerCase() ?? ''
  if (!filename) return false
  if (!filename.includes('.')) return false
  if (filename.startsWith('.')) return false
  const extension = filename.slice(filename.lastIndexOf('.') + 1).trim()
  if (!extension) return false
  return !SUPPORTED_TEXT_EXTENSIONS_BLOCK.has(extension)
}


function MarkdownTextDocumentRuntimeBlock({
  path,
  typographyProfile,
  active = true,
  countsAsReading = false,
  initialMode = 'view',
  onSaved,
  onOpenPath,
  onOpenPathForEdit,
  onOpenAsNotebook,
  onClose,
  showCloseButton = false,
  besideSidebar = false,
  className,
  topBarHidden: topBarHiddenProp,
}: MarkdownDocumentBlockProps) {
  const { layout } = useUILayoutBlock()
  const { resolvedColorMode } = useUIThemeBlock()
  const isIosSurface = layout.surface === 'capacitor-ios'
  const isElectronSurface = layout.surface === 'electron'
  const isIosPhone = isIosSurface && layout.mode === 'phone'
  const [mode, setMode] = useState<MarkdownViewerMode>(initialMode)
  const [content, setContent] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [baseMtime, setBaseMtime] = useState<number | null>(null)
  const [baseCtime, setBaseCtime] = useState<number | null>(null)
  const [baseHash, setBaseHash] = useState<string | null>(null)

  const [sizeBytes, setSizeBytes] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [autoSaving, setAutoSaving] = useState(false)
  const [manualSaveFeedbackVisible, setManualSaveFeedbackVisible] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [navigationError, setNavigationError] = useState<string | null>(null)
  const [conflict, setConflict] = useState<MarkdownDocumentConflictError | null>(null)
  const [showMeta, setShowMeta] = useState(false)
  const [topBarHiddenInViewMode] = useState<boolean>(
    () => getStorageItem(STORAGE_KEYS.markdownDocumentTopBarHidden) === '1',
  )
  const [showAiPanel, setShowAiPanel] = useState(false)
  const [viewMindmapPanelOpen, setViewMindmapPanelOpen] = useState(false)
  // iPhone: the reading view's Contents/Mindmap strip is folded into the header row until asked for.
  const [phoneContentsOpen, setPhoneContentsOpen] = useState(false)
  const [editorSettings] = useState<MarkdownEditorSettingsBlock>(
    () => readMarkdownEditorSettingsBlock(),
  )
  // Auto-save is the only mode (manual removed 2026-10-28). This is just the
  // hover time for the status line.
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null)
  const [saveConfirmToken, setSaveConfirmToken] = useState(0)
  const excalidrawSaveOkRef = useRef(false)
  const [meta, setMeta] = useState<MarkdownMeta | null>(null)
  const [viewMarkdown, setViewMarkdown] = useState('')
  const [pendingFullRender, setPendingFullRender] = useState(false)
  const [filenameDraft, setFilenameDraft] = useState('')
  const [isHeaderRenameActive, setIsHeaderRenameActive] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameError, setRenameError] = useState<string | null>(null)
  const isExcalidrawDoc = isExcalidrawPathBlock(path)
  const chromeContainerRef = useRef<HTMLDivElement | null>(null)
  const readingSurfaceRef = useRef<HTMLDivElement | null>(null)
  const contentScrollRef = useRef<HTMLDivElement | null>(null)
  const viewerStripRef = useRef<HTMLDivElement | null>(null)
  // Find-in-note: null = follow the vault search words; a string = typed into
  // the bar after ⌘F (this note only).
  const [findText, setFindText] = useState<string | null>(null)
  const [findFocusKey, setFindFocusKey] = useState(0)
  const searchWords = useSyncExternalStore(onSearchHighlightWordsBlock, getSearchHighlightWordsBlock)
  const lastScrollTopRef = useRef(0)
  const scrollRunRef = useRef(0)
  const [isHeaderHidden, setIsHeaderHidden] = useState(false)
  const [headerHeight, setHeaderHeight] = useState(0)
  const headerRenameInputRef = useRef<HTMLInputElement | null>(null)
  // iPhone: this pane is card-white, so the shell's reserved status-bar inset
  // shows as a grey band above it. Ask for a paper-colored inset while we're
  // the active pane — and release it on unmount/deactivate, since document
  // panes stay mounted behind `hidden` when you switch files.
  useEffect(() => {
    if (!isIosPhone || !active) return
    return claimPageTopInsetBlock('paper')
  }, [isIosPhone, active])
  const manualSaveFeedbackTimeoutRef = useRef<number | null>(null)
  const excalidrawSceneRef = useRef<ParsedExcalidrawScene | null>(null)
  const excalidrawApiRef = useRef<ExcalidrawCanvasApiBlock | null>(null)
  const ignoreInitialExcalidrawChangeRef = useRef(true)
  const [hasExcalidrawChanges, setHasExcalidrawChanges] = useState(false)
  /** Set when the shrink guard refuses an auto-save. Auto-save must not simply
   *  retry on its timer — the scene has not changed, so it would fail again
   *  every 2 seconds forever, burning a wakeup each time (ENERGY contract) and
   *  re-raising the same banner. Cleared by the next real scene change, which
   *  is new information and worth one more attempt. */
  const [excalidrawAutoSaveBlocked, setExcalidrawAutoSaveBlocked] = useState(false)
  const [excalidrawImmersive, setExcalidrawImmersive] = useState(false)
  // While focus mode is up, the native iOS chrome hides so the fullscreen
  // overlay owns the screen (it's a web-layer div — the native bar would
  // cover its header otherwise).
  useNativeChromeImmersionBlock(excalidrawImmersive)
  const markdownSaveInFlightRef = useRef(false)
  const markdownSavePromiseRef = useRef<Promise<boolean> | null>(null)
  const markdownEditBaselineRef = useRef<MarkdownEditBaselineState | null>(null)
  const markdownCancelRevertInFlightRef = useRef(false)
  const excalidrawCrashMarkerClearTimeoutRef = useRef<number | null>(null)
  const preserveExcalidrawCrashMarkerOnUnmountRef = useRef(false)
  const handleSaveRef = useRef<(trigger?: ExcalidrawSaveTriggerBlock) => Promise<void>>(async () => {})
  /** Elements in the drawing as it stands on disk, for the shrink guard.
   *
   *  `null` means "not counted yet"; the save path fills it lazily and then
   *  carries it forward from its own writes, so a document is parsed for this
   *  at most once per open. Reset when the document changes.
   *
   *  Staleness after an *external* edit is deliberate and harmless: a stale
   *  count only makes the guard more or less strict, and a genuine external
   *  edit is caught by the mtime/hash conflict check regardless. */
  const excalidrawBaselineCountRef = useRef<number | null>(null)
  /** Has the Excalidraw API attached for the document currently open?
   *
   *  The crash marker's whole meaning depends on this: a teardown after a
   *  successful attach is a normal close, a teardown before one is a mount that
   *  never finished. */
  const excalidrawApiEverAttachedRef = useRef(false)
  /** Text characters in the drawing as it stands on disk. Counted alongside the
   *  element count and carried forward the same way. */
  const excalidrawBaselineTextCharsRef = useRef<number | null>(null)

  // Annotations are never only in the canvas. See docs/contracts/DURABILITY.md.
  // Independent of auto-save, which decides when the *file*
  // is written, not whether a second copy of the work exists.
  const excalidrawJournal = useExcalidrawDraftJournalBlock(useCallback(() => {
    const api = excalidrawApiRef.current
    if (!api) return null
    return api.getSceneElementsBlock() as unknown as ExcalidrawElementLikeBlock[]
  }, []))

  const loadDocument = useCallback(async (seedDraft = false) => {
    setLoading(true)
    setError(null)
    setSaveError(null)
    setNavigationError(null)
    setConflict(null)
    setHasExcalidrawChanges(false)
    setExcalidrawImmersive(false)
    markdownEditBaselineRef.current = null
    markdownCancelRevertInFlightRef.current = false
    excalidrawSceneRef.current = null
    excalidrawApiRef.current = null
    ignoreInitialExcalidrawChangeRef.current = true
    try {
      const data = await readMarkdownDocument(path, { includeHash: false })
      setContent(data.content)
      setDraft(seedDraft && !isExcalidrawDoc ? data.content : '')
      setBaseMtime(data.mtime)
      setBaseCtime(data.ctime)
      setBaseHash(data.hash)
      setSizeBytes(data.size)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load file')
      setContent(null)
      setDraft('')
      setBaseMtime(null)
      setBaseCtime(null)
      setBaseHash(null)
      setSizeBytes(0)
    } finally {
      setLoading(false)
    }
  }, [isExcalidrawDoc, path])

  useEffect(() => {
    setMode(initialMode)
    void loadDocument(initialMode === 'edit')
  }, [initialMode, loadDocument, path])

  const externalReloadStateRef = useRef({
    isEditing: false,
    hasChanges: false,
    baseMtime: null as number | null,
    baseHash: null as string | null,
    draft: '',
    content: null as string | null,
    loading: false,
    saving: false,
    autoSaving: false,
    hasConflict: false,
    isExcalidrawDoc: false,
  })

  useEffect(() => {
    return addGlobalSyncRefreshListenerBlock(() => {
      const snap = externalReloadStateRef.current
      if (snap.loading || snap.saving || snap.autoSaving || snap.hasConflict) return

      if (!snap.isEditing) {
        void loadDocument(false)
        return
      }

      if (!snap.hasChanges) {
        void loadDocument(true)
        return
      }

      if (snap.isExcalidrawDoc) return
      const baseMtime = snap.baseMtime
      const baseHash = snap.baseHash
      if (baseMtime === null) return

      void (async () => {
        try {
          const current = await readMarkdownDocument(path)
          const mtimeChanged = current.mtime !== baseMtime
          const hashChanged = baseHash !== null && current.hash !== baseHash
          if (!mtimeChanged && !hashChanged) return
          setConflict(new MarkdownDocumentConflictError(
            'This file changed on disk while you were editing.',
            {
              currentMtime: current.mtime,
              currentHash: current.hash,
              currentContent: current.content,
            },
          ))
          setSaveError('This file changed on disk while you were editing.')
        } catch {
          // ignore — surface on next save attempt
        }
      })()
    })
  }, [loadDocument, path])

  // An edit made outside the app (an agent, Obsidian, iCloud) shows up without
  // a manual refresh. Unlike the refresh button this swaps content in place —
  // no loading state, so the reader keeps their scroll position. Unsaved work
  // is never overwritten: a dirty editor gets the conflict banner instead, and
  // an Excalidraw canvas being edited is left alone (the save path's
  // mtime/hash check still catches the change).
  useEffect(() => {
    let timer: number | null = null
    const samePath = (candidate: string) => candidate.replace(/\\/g, '/').replace(/^\.?\//, '')
    const target = samePath(path)
    const reloadInPlace = async () => {
      const snap = externalReloadStateRef.current
      if (snap.loading || snap.saving || snap.autoSaving || snap.hasConflict) return
      if (snap.isEditing && snap.isExcalidrawDoc) return
      try {
        const current = await readMarkdownDocument(path)
        if (current.mtime === snap.baseMtime && current.content === snap.content) return
        const now = externalReloadStateRef.current
        if (now.saving || now.autoSaving) return
        if (now.isEditing && now.hasChanges) {
          setConflict(new MarkdownDocumentConflictError(
            'This file changed on disk while you were editing.',
            {
              currentMtime: current.mtime,
              currentHash: current.hash,
              currentContent: current.content,
            },
          ))
          setSaveError('This file changed on disk while you were editing.')
          return
        }
        const previous = now.content
        setContent(current.content)
        // Only follow the disk if the editor still holds what we last loaded —
        // a keystroke that landed during the read wins.
        if (now.isEditing) setDraft(draft => (draft === previous ? current.content : draft))
        setBaseMtime(current.mtime)
        setBaseCtime(current.ctime)
        setBaseHash(current.hash)
        setSizeBytes(current.size)
      } catch {
        // Gone or unreadable mid-write — the next event (or refresh) retries.
      }
    }
    const unsubscribe = subscribeExternalVaultChangesBlock(change => {
      if (change.kind !== 'change' && change.kind !== 'add') return
      if (change.relPath === null || samePath(change.relPath) !== target) return
      // Writers often save in a couple of steps; read once they settle.
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = null
        void reloadInPlace()
      }, 300)
    })
    return () => {
      unsubscribe()
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [path])

  useEffect(() => {
    if (!excalidrawImmersive) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExcalidrawImmersive(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [excalidrawImmersive])

  useEffect(() => {
    if (mode !== 'edit' || !isExcalidrawDoc) return
    markExcalidrawCrashStageBlock(path, 'editor_mounting')
  }, [isExcalidrawDoc, mode, path])

  const triggerManualSaveFeedback = useCallback(() => {
    if (manualSaveFeedbackTimeoutRef.current !== null) {
      window.clearTimeout(manualSaveFeedbackTimeoutRef.current)
    }
    setManualSaveFeedbackVisible(true)
    manualSaveFeedbackTimeoutRef.current = window.setTimeout(() => {
      setManualSaveFeedbackVisible(false)
      manualSaveFeedbackTimeoutRef.current = null
    }, 1600)
  }, [])

  useEffect(() => {
    return () => {
      if (manualSaveFeedbackTimeoutRef.current !== null) {
        window.clearTimeout(manualSaveFeedbackTimeoutRef.current)
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      if (excalidrawCrashMarkerClearTimeoutRef.current !== null) {
        window.clearTimeout(excalidrawCrashMarkerClearTimeoutRef.current)
        excalidrawCrashMarkerClearTimeoutRef.current = null
      }
      if (!preserveExcalidrawCrashMarkerOnUnmountRef.current) {
        clearExcalidrawCrashMarkerBlock()
      }
    }
  }, [])

  const filename = path.split('/').pop() || path
  // A file from outside the vault shows its real folder, not vault crumbs, and
  // cannot be renamed (main serves only the exact path it granted).
  const isExternalDocument = isExternalDocumentPathBlock(path)
  const isLinkedDocument = isLinkedDocumentPathBlock(path)
  const breadcrumb = isLinkedDocument
    ? linkedDocumentBreadcrumbBlock(path)
    : isExternalDocument
    ? path.slice(0, path.lastIndexOf('/')) || '/'
    : path.split('/').slice(0, -1).join(' / ')
  const canRenameInHeader = !isExternalDocument && !isLinkedDocument && !!(onOpenPathForEdit || onOpenPath)
  const obsidianUrl = buildObsidianOpenUrl(path)
  const openInSystemLabel = getOpenInSystemLabelOrch()
  const canOpenInSystem = openInSystemLabel !== null && !isLinkedDocumentPathBlock(path)
  const openInSystemButtonLabel = openInSystemLabel ?? 'System'
  const openLinkedPath = onOpenPath ?? onOpenPathForEdit
  const openRelatedThoughtPath = onOpenPathForEdit ?? onOpenPath
  const normalizePathForCompare = useCallback((candidate: string): string => (
    candidate
      .trim()
      .replace(/\\/g, '/')
      .replace(/^\.?\//, '')
      .toLowerCase()
  ), [])

  const isEditing = mode === 'edit'

  // Reading holds the display awake. Scoped to the *active*
  // document in *view* mode: editing already produces a steady stream of taps
  // that keep the idle timer happy, and an inactive/background tab isn't being
  // read. Users can turn this off in Settings ▸ Theme.
  //
  // Excalidraw is the exception to the editing rule. A canvas in edit mode is
  // still mostly *looked at* — a diagram or a page of handwritten notes you sit
  // with and think about — and on iPad the Pencil hovering above the glass is
  // not a touch, so the idle timer fires mid-thought exactly as it would while
  // reading. The canvas therefore holds the lease in both modes.
  //
  // This predicate is also what "reading" means for time accounting, so the
  // two consumers below share one expression rather than each deriving their
  // own — a wake lock held while nothing is being counted (or the reverse)
  // would be a silent disagreement about the same question.
  // `active` is pane selection *within* a surface — it stays true for a
  // document in a workspace tab you navigated away from, because every tab
  // stays mounted behind `visibility: hidden`. A document nobody can see is
  // not being read and must not hold the screen awake, so surface visibility
  // is part of the same predicate. RouteActivityContextBlock defaults to true,
  // so surfaces outside a provider (the slide-over, which is always on top)
  // are unaffected.
  const surfaceVisible = useRouteActivityBlock()
  const attending = surfaceVisible && active && (!isEditing || isExcalidrawDoc)
    && !loading && error === null
  useScreenWakeLockBlock(attending)

  // A reading span is filed against the document's uuid when it has one, so a
  // rename doesn't split its history. Read off the saved content rather than
  // the draft: an in-flight edit to the frontmatter should not retarget the
  // sitting that is already underway.
  const documentUuid = useMemo(() => {
    const { frontmatter } = splitFrontmatter(content ?? '')
    if (!frontmatter) return null
    const raw = parseFrontmatterObject(frontmatter).uuid
    return typeof raw === 'string' && raw.trim() ? raw.trim() : null
  }, [content])

  const readingTextSource = useMemo(() => textReadingSourceOrch(path, documentUuid), [documentUuid, path])

  // The canvas publishes a viewport reader; reading attention pulls it to
  // record *where* on the canvas the time went. Held as state so mounting the
  // canvas restarts the sitting with stations enabled rather than silently
  // measuring a canvas with no `where`.
  const [canvasSamplers, setCanvasSamplers] = useState<CanvasSamplersBlock | null>(null)
  const handleCanvasViewportSampler = useCallback(
    (samplers: CanvasSamplersBlock | null) => setCanvasSamplers(samplers),
    [],
  )

  // Back / Forward return to where you were in this note (useScrollMemoryBlock).
  const isThisNoteRoute = useCallback(
    (route: string) => parseTabRoute(route).search.get('file')?.trim() === path,
    [path],
  )
  useScrollMemoryBlock(path, contentScrollRef, !loading && !pendingFullRender && content !== null && error === null, isThisNoteRoute)

  useReadingAttentionBlock(countsAsReading && !isLinkedDocument ? path : null, attending, {
    surfaceRef: readingSurfaceRef,
    scrollRef: contentScrollRef,
    uuid: documentUuid,
    canvasSamplers,
    inputs: { surfaceVisible, active, isEditing, loading, errored: error !== null },
  })

  // Live preview makes the view/edit split mostly ceremonial for text docs.
  // Entering editing is a long-press on EVERY surface (mouse and touch alike):
  // a plain click stays reading, holding ~450ms drops you into the editor at
  // the press point. Uniform "hold to edit" kills accidental-edit clicks on
  // desktop/Electron and matches the touch gesture, while the pencil stays as
  // the discoverable primary. Excalidraw/HTML docs keep explicit edit only.
  const livePreviewTextDoc = editorSettings.livePreviewSyntaxHiding && !isExcalidrawDoc && !isHtmlDocumentPathBlock(path)
  const longPressToEditActive = livePreviewTextDoc

  const pendingEditCaretHintRef = useRef<{ before: string; after: string } | null>(null)
  const longPressTimerRef = useRef<number | null>(null)
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null)

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    longPressStartRef.current = null
  }

  const captureCaretHintAtPoint = (ownerDocument: Document, x: number, y: number) => {
    pendingEditCaretHintRef.current = null
    const doc = ownerDocument as Document & {
      caretRangeFromPoint?: (px: number, py: number) => Range | null
    }
    const range = doc.caretRangeFromPoint?.(x, y)
    const node = range?.startContainer
    if (range && node && node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? ''
      const offset = range.startOffset
      pendingEditCaretHintRef.current = {
        before: text.slice(Math.max(0, offset - 24), offset),
        after: text.slice(offset, offset + 32),
      }
    }
  }

  const handleViewPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (!longPressToEditActive || loading || !!error) return
    // Primary button / touch / pen only — never right-click or secondary.
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    if (target.closest('a,button,input,textarea,select,summary,[role="button"],img,video,audio')) return
    const ownerDocument = event.currentTarget.ownerDocument
    const { clientX, clientY } = event
    longPressStartRef.current = { x: clientX, y: clientY }
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null
      // If the hold turned into a text selection, respect that — don't hijack.
      const selection = ownerDocument.getSelection?.()
      if (selection && !selection.isCollapsed) { longPressStartRef.current = null; return }
      captureCaretHintAtPoint(ownerDocument, clientX, clientY)
      startEditing()
    }, 450)
  }

  const handleViewPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const start = longPressStartRef.current
    if (!start) return
    // Any real movement means scrolling or selecting, not a long-press.
    if (Math.abs(event.clientX - start.x) > 10 || Math.abs(event.clientY - start.y) > 10) {
      clearLongPressTimer()
    }
  }
  // HTML in a linked code folder is source to read, so it never runs as a page.
  const isHtmlDoc = isHtmlDocumentPathBlock(path) && !isLinkedCodeDocumentPathBlock(path)
  // Code files (.ts/.py/.json/…) are read/edited as code, never as markdown —
  // the prose renderer wraps comments/imports as paragraphs. In view mode they
  // get a read-only syntax-highlighted CM6 surface instead of ReactMarkdown.
  const isCodeDoc = !isExcalidrawDoc && !isHtmlDoc && editorLanguageKindBlock(path).kind === 'code'
  // What this file is about to need, started while it is still being read. The
  // editor waits until the note is on screen, so it costs the first paint
  // nothing and is there before anyone can reach the pencil.
  const noteSettled = content !== null && !pendingFullRender
  useEffect(() => {
    if (isExcalidrawDoc) {
      ExcalidrawDocumentLazyBlock.preload()
      return
    }
    if (isCodeDoc) CodeDocumentViewBlock.preload()
    if (isLinkedDocument) return
    if (isEditing) {
      preloadMarkdownRichEditorBlock()
      return
    }
    if (noteSettled) return scheduleDeferredWork(preloadMarkdownRichEditorBlock)
  }, [isCodeDoc, isEditing, isExcalidrawDoc, isLinkedDocument, noteSettled])
  const supportsMindmap = !isExcalidrawDoc
    && !isHtmlDoc
    && /\.md$/i.test(path)
    && !/\.excalidraw\.md$/i.test(path)
  const effectiveTopBarHidden = topBarHiddenProp !== undefined ? topBarHiddenProp : topBarHiddenInViewMode
  const hideTopBarInView = !isEditing && effectiveTopBarHidden
  const headerPeek = useHeaderPeekBlock(hideTopBarInView)

  // Find-in-note — one bar, both modes, two sources. The vault search words
  // (explorer filter, ⌘K) light up on their own; ⌘F opens the bar to type,
  // which overrides them for this note. Reading mode paints with
  // useNoteFindInViewBlock, edit mode with the editor's findMatchLayerBlock;
  // both use the same matcher, so they light the same text.
  // Highlights belong to the note, not to focus: a background tab keeps its
  // matches (and your place among them) so switching back doesn't re-scan and
  // jump. Only the bar and the keys follow the active note.
  const findCapable = !isExcalidrawDoc && !isHtmlDoc && !isCodeDoc
  const findEligible = active && findCapable
  useEffect(() => { setFindText(null) }, [searchWords])
  const findQuery = useMemo(
    () => (findText !== null ? literalFindQueryBlock(findText) : wordsFindQueryBlock(searchWords)),
    [findText, searchWords],
  )
  const findBarOpen = findEligible && (findText !== null || searchWords.length > 0)
  const openFind = useCallback(() => {
    setFindText(prev => prev ?? searchWords.join(' '))
    setFindFocusKey(key => key + 1)
  }, [searchWords])
  const closeFind = useCallback(() => {
    setFindText(null)
    if (searchWords.length > 0) setSearchHighlightQueryBlock(null)
  }, [searchWords])
  const bodyEditorRef = useRef<MarkdownRichEditorBlockHandle | null>(null)
  // The bar floats just under the sticky chrome (header + the reading view's
  // Contents strip), so it never sits on the toolbar or across the strip's rule.
  const [viewerStripHeight, setViewerStripHeight] = useState(0)
  useEffect(() => {
    const el = viewerStripRef.current
    if (!el || isEditing) {
      setViewerStripHeight(0)
      return
    }
    const measure = () => setViewerStripHeight(el.offsetHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [isEditing, loading, findBarOpen])
  const findBarTop = (isHeaderHidden ? 0 : headerHeight) + viewerStripHeight + 10
  const [editFindMatches, setEditFindMatches] = useState<{ count: number; current: number } | null>(null)
  // The editor reports on every edit while find is on; only re-render the
  // note when the count or position actually moved.
  const reportEditFindMatches = useCallback((next: { count: number; current: number }) => {
    setEditFindMatches(prev => (prev && prev.count === next.count && prev.current === next.current ? prev : next))
  }, [])
  useEffect(() => { if (!findQuery) setEditFindMatches(null) }, [findQuery])
  const viewFind = useNoteFindInViewBlock(findCapable && !isEditing, findQuery)
  /* The prose element, for the highlight layer. Find-in-view takes the same
     element through a callback ref, so one stable callback feeds both. */
  const readingTextRef = useRef<HTMLElement | null>(null)
  const viewFindRef = viewFind.ref
  const setReadingTextElement = useCallback((element: HTMLElement | null) => {
    readingTextRef.current = element
    viewFindRef(element)
  }, [viewFindRef])
  const findMatches = isEditing ? editFindMatches : viewFind.matches
  const stepViewFind = viewFind.step
  const stepFind = useCallback((direction: 1 | -1) => {
    if (isEditing) bodyEditorRef.current?.stepFind(direction)
    else stepViewFind(direction)
  }, [isEditing, stepViewFind])
  // Reading mode: ⌘F / ⌘G / ⇧⌘G here (edit mode: the editor's own keymap).
  useEffect(() => {
    if (!findEligible || isEditing) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return
      const key = event.key.toLowerCase()
      if (key === 'f') {
        event.preventDefault()
        openFind()
      } else if (key === 'g' && findBarOpen) {
        event.preventDefault()
        stepFind(event.shiftKey ? -1 : 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [findBarOpen, findEligible, isEditing, openFind, stepFind])

  useEffect(() => {
    const el = chromeContainerRef.current
    if (!el) {
      setHeaderHeight(0)
      return
    }
    if (hideTopBarInView) {
      setHeaderHeight(0)
      return
    }
    const measure = () => setHeaderHeight(el.offsetHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [hideTopBarInView, showMeta, isEditing, isIosPhone])
  const hasTextChanges = isEditing && content !== null && draft !== content
  const hasChanges = isExcalidrawDoc ? (isEditing && hasExcalidrawChanges) : hasTextChanges

  externalReloadStateRef.current = {
    isEditing,
    hasChanges,
    baseMtime,
    baseHash,
    draft,
    content,
    loading,
    saving,
    autoSaving,
    hasConflict: conflict !== null,
    isExcalidrawDoc,
  }
  const saveStatus: SaveStatusKindBlock = !isEditing
    ? 'idle'
    : (saving || autoSaving)
      ? 'saving'
      : saveError
        ? 'failed'
        : hasChanges ? 'pending' : 'saved'
  const shouldPadViewerContent = !isEditing && !isExcalidrawDoc && !isHtmlDoc
  const htmlHeaderCollapses = isHtmlDoc && !isEditing
  const htmlRunsToEdges = htmlHeaderCollapses && !loading && !error && content !== null
  // Exclude only true mobile Capacitor surfaces — NOT Electron. Capacitor's
  // isNativePlatform() returns true on Electron, so `!isCapacitorNative` wrongly
  // hid the rail there; gate on the resolved surface (which is 'electron' first).
  const isMobileNativeSurface = layout.surface === 'capacitor-ios' || layout.surface === 'capacitor-android'
  const showMiniNavRail = layout.mode === 'desktop' && !isMobileNativeSurface && !isHtmlDoc
  const sessionTelemetry = useSessionTelemetryBlock(showMiniNavRail)
  const miniNavAiTouch = useMemo(() => {
    if (!sessionTelemetry) return null
    const rel = path.replace(/^\.?\//, '')
    const kind = sessionTelemetry.all.files.get(rel) ?? sessionTelemetry.all.files.get(path)
    if (!kind) return null
    // Name the most recently active session that touched this note.
    const session = sessionTelemetry.sessions.find(s => s.files.has(rel) || s.files.has(path))
    return { kind, topic: session?.topic ?? '' }
  }, [path, sessionTelemetry])
  const displayContent = useMemo(
    () => {
      if (content === null) return ''
      const stripped = stripFrontmatter(content)
      // A note drawn on in New Note keeps its canvas as a fenced JSON block;
      // the reader shows the prose and never that raw payload.
      return parseNoteCanvasBlock(stripped).bodyWithoutCanvas
    },
    [content],
  )
  const { frontmatter: draftFrontmatter, body: displayDraft } = useMemo(
    () => splitFrontmatter(draft),
    [draft],
  )
  const viewerTableOfContents = useMemo(
    () => (isHtmlDoc ? [] : parseMarkdownTableOfContentsBlock(displayContent)),
    [displayContent, isHtmlDoc],
  )
  const viewerSectionRows = useMemo(
    () => buildMarkdownSectionRowsBlock(viewerTableOfContents),
    [viewerTableOfContents],
  )
  const numberViewerHeadings = useMemo(
    () => shouldNumberMarkdownHeadingsBlock(viewerSectionRows),
    [viewerSectionRows],
  )
  // After every render, not on a dependency list: the markdown re-renders for
  // reasons of its own (a new renderer, a new text) and may then hand back
  // fresh heading elements.
  useLayoutEffect(() => {
    const root = contentScrollRef.current?.querySelector('[data-markdown-nav-root]')
    if (root) tagMarkdownHeadingElementsBlock(root, viewerSectionRows, numberViewerHeadings)
  })
  // Both of these parse YAML, and `draft` changes on every keystroke: keyed on
  // the properties alone, typing in the body runs neither.
  const propertiesText = isEditing ? draft : (content ?? '')
  const frontmatterMetaSource = useMemo(() => frontmatterSourceBlock(propertiesText), [propertiesText])
  const frontmatterMeta = useMemo(
    () => buildFrontmatterMetaState(frontmatterMetaSource),
    [frontmatterMetaSource],
  )
  const memorizedSessions = useMemo(
    () => readMemorizedSessions(frontmatterMetaSource),
    [frontmatterMetaSource],
  )
  const excalidrawEditorContent = useMemo(
    () => (draft || content || ''),
    [content, draft],
  )
  const setDraftFrontmatterYaml = useCallback((nextYamlText: string) => {
    setDraft((current) => {
      const { body } = splitFrontmatter(current)
      const nextFrontmatter = yamlTextToFrontmatterBlock(nextYamlText)
      return `${nextFrontmatter}${body}`
    })
  }, [])

  useEffect(() => {
    setFilenameDraft(filename)
    setRenameError(null)
    setRenaming(false)
    setIsHeaderRenameActive(false)
  }, [filename])

  useEffect(() => {
    if (isEditing) return
    setIsHeaderRenameActive(false)
  }, [isEditing])

  useEffect(() => {
    if (!isHeaderRenameActive) return
    const input = headerRenameInputRef.current
    if (!input) return
    input.focus()
    input.select()
  }, [isHeaderRenameActive])
  const applyStewardSuggestionToDraft = useCallback((suggestion: StewardMetadataSuggestion) => {
    setDraft((current) => {
      const { frontmatter, body } = splitFrontmatter(current)
      const next = parseFrontmatterObject(frontmatter)
      const now = new Date().toISOString()
      const summary = suggestion.summary.trim()
      const suggestionParent = suggestion.suggestedIdeaKey || suggestion.suggestedEpicKey
      const tags = suggestion.tags.map(tag => tag.trim()).filter(Boolean)

      next.tags = tags
      next.ai_summary = summary
      next.ai_generated = true
      next.last_ai_update = now
      next.updated_at = now
      const existingDescription = typeof next.description === 'string' ? next.description.trim() : ''
      if (!existingDescription && summary) next.description = summary

      const rawAiSuggestions = next.ai_suggestions
      const aiSuggestions = (
        rawAiSuggestions && typeof rawAiSuggestions === 'object' && !Array.isArray(rawAiSuggestions)
          ? { ...(rawAiSuggestions as Record<string, unknown>) }
          : {}
      )
      const related = Array.isArray(aiSuggestions.related)
        ? [...aiSuggestions.related]
        : []
      const relatedMap = new Map<string, { key: string; reason: string; score: number }>()
      for (const entry of related) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
        const key = typeof (entry as Record<string, unknown>).key === 'string'
          ? String((entry as Record<string, unknown>).key).trim()
          : ''
        if (!key) continue
        const reason = typeof (entry as Record<string, unknown>).reason === 'string'
          ? String((entry as Record<string, unknown>).reason)
          : 'Suggested related context'
        const scoreRaw = (entry as Record<string, unknown>).score
        const score = typeof scoreRaw === 'number' ? scoreRaw : 0.5
        relatedMap.set(key, { key, reason, score })
      }
      if (suggestion.suggestedEpicKey) {
        relatedMap.set(suggestion.suggestedEpicKey, {
          key: suggestion.suggestedEpicKey,
          reason: 'Suggested epic context',
          score: 0.6,
        })
      }
      if (suggestion.suggestedIdeaKey) {
        relatedMap.set(suggestion.suggestedIdeaKey, {
          key: suggestion.suggestedIdeaKey,
          reason: 'Suggested idea context',
          score: 0.8,
        })
      }

      aiSuggestions.related = [...relatedMap.values()]
      if (suggestionParent) {
        aiSuggestions.suggested_move = { parent: suggestionParent }
      } else {
        delete aiSuggestions.suggested_move
      }
      next.ai_suggestions = aiSuggestions

      return `${frontmatterObjectToBlock(next)}${body}`
    })
  }, [])
  const handleApplyStewardSuggestion = useCallback(async (suggestion: StewardMetadataSuggestion) => {
    if (frontmatterMeta.parseError) {
      throw new Error('Fix YAML parse errors before accepting this purpose proposal.')
    }
    applyStewardSuggestionToDraft(suggestion)
  }, [applyStewardSuggestionToDraft, frontmatterMeta.parseError])
  // Fences an optional module draws (markdownFenceRendererBlock); a module loading redraws them.
  useEffect(() => { ensureMarkdownFenceRenderersBlock() }, [])
  const { markdownRemarkPlugins, markdownRehypePlugins, renderedViewMarkdown, shouldRelaxWhitespacePreservation, linkPreview, markdownComponents } = useMarkdownViewRenderingBlock({ editorSettings, openLinkedPath, path, setNavigationError, viewMarkdown })

  const scrollViewToHeading = useCallback(async (heading: MarkdownTableOfContentsItemBlock) => {
    if (pendingFullRender) {
      setViewMarkdown(displayContent)
      setPendingFullRender(false)
      await yieldToNextFrame()
      await yieldToNextFrame()
    }

    const container = contentScrollRef.current
    const headingElements = container
      ? Array.from(container.querySelectorAll<HTMLElement>('[data-markdown-heading-id]'))
      : Array.from(document.querySelectorAll<HTMLElement>('[data-markdown-heading-id]'))
    const target = headingElements.find((element) => element.dataset.markdownHeadingId === heading.id)
    if (!target) return
    // Land the heading ~1/3 down the viewport (near-center, slightly high) to
    // match the mini-nav rail's landing so the two outline panels behave alike.
    if (container) {
      const containerRect = container.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      const offsetTop = targetRect.top - containerRect.top + container.scrollTop
      const max = Math.max(container.scrollHeight - container.clientHeight, 0)
      const top = Math.max(0, Math.min(max, offsetTop - container.clientHeight / 3))
      container.scrollTo({ top, behavior: 'smooth' })
    } else {
      const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - window.innerHeight / 3)
      window.scrollTo({ top, behavior: 'smooth' })
    }
  }, [displayContent, pendingFullRender])

  useEffect(() => {
    if (!hasChanges || !manualSaveFeedbackVisible) return
    setManualSaveFeedbackVisible(false)
  }, [hasChanges, manualSaveFeedbackVisible])

  useEffect(() => {
    if (content === null) {
      setMeta(null)
      return
    }

    // Prefer YAML frontmatter dates (e.g. obsidian `created_at`/`updated_at`) over
    // fs stats — on iCloud/cloud-mirrored vaults birthtime and mtime are often equal.
    const resolved = resolveFrontmatterDatesBlock(content, {
      ctimeSeconds: baseCtime,
      mtimeSeconds: baseMtime,
    })
    const createdLabel = resolved.created ? resolved.created.toLocaleString() : formatUnixTimestampForMeta(baseCtime)
    const updatedLabel = resolved.updated ? resolved.updated.toLocaleString() : formatUnixTimestampForMeta(baseMtime)

    setMeta({
      lines: null,
      words: null,
      headings: null,
      size: formatBytes(sizeBytes),
      createdAt: createdLabel,
      updatedAt: updatedLabel,
    })

    if (!showMeta) return

    let cancelled = false
    const cancelDeferred = scheduleDeferredWork(() => {
      if (cancelled) return
      setMeta({
        lines: content.split('\n').length,
        words: content.split(/\s+/).filter(Boolean).length,
        headings: (content.match(/^#{1,6}\s/gm) || []).length,
        size: formatBytes(sizeBytes),
        createdAt: createdLabel,
        updatedAt: updatedLabel,
      })
    })

    return () => {
      cancelled = true
      cancelDeferred()
    }
  }, [baseCtime, baseMtime, content, showMeta, sizeBytes])

  useEffect(() => {
    if (content === null || isEditing || isExcalidrawDoc || isHtmlDoc) {
      setPendingFullRender(false)
      setViewMarkdown(displayContent)
      return
    }

    if (displayContent.length <= DEFERRED_RENDER_CHARS) {
      setPendingFullRender(false)
      setViewMarkdown(displayContent)
      return
    }

    let cancelled = false
    setViewMarkdown(displayContent.slice(0, DEFERRED_RENDER_CHARS))
    setPendingFullRender(true)
    const cancelDeferred = scheduleDeferredWork(() => {
      if (cancelled) return
      setViewMarkdown(displayContent)
      setPendingFullRender(false)
    })

    return () => {
      cancelled = true
      cancelDeferred()
    }
  }, [content, displayContent, isEditing, isExcalidrawDoc, isHtmlDoc, path])

  const handleExcalidrawSceneChange = useCallback((scene: ParsedExcalidrawScene) => {
    if (!isIosSurface) {
      excalidrawSceneRef.current = scene
    }

    if (ignoreInitialExcalidrawChangeRef.current) {
      ignoreInitialExcalidrawChangeRef.current = false
      return
    }

    setHasExcalidrawChanges(true)
    // New information: worth one more attempt if the guard refused the last one.
    setExcalidrawAutoSaveBlocked(false)
    // Trailing debounce inside — a stroke in progress keeps resetting it, so
    // this never runs mid-stroke.
    excalidrawJournal.noteSceneChanged()
  }, [excalidrawJournal, isIosSurface])

  // A different document means a different baseline.
  useEffect(() => {
    excalidrawBaselineCountRef.current = null
    excalidrawBaselineTextCharsRef.current = null
    excalidrawApiEverAttachedRef.current = false
  }, [path])

  // Annotations from a session that ended badly. Looked for once per document,
  // and only offered — never applied on its own. Silently mutating someone's
  // drawing on open would be its own kind of loss.
  const [recoverableAnnotations, setRecoverableAnnotations] = useState<
    { id: string; delta: ExcalidrawSceneDeltaBlock; updatedAt: string } | null
  >(null)

  useEffect(() => {
    if (!isExcalidrawDoc) { setRecoverableAnnotations(null); return }
    let cancelled = false
    void (async () => {
      const drafts = await readAllDraftsBlock().catch(() => [])
      if (cancelled) return
      const mine = drafts
        .filter(d => d.kind === 'excalidraw-delta' && d.targetPath === path)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
      if (!mine) { setRecoverableAnnotations(null); return }
      try {
        setRecoverableAnnotations({
          id: mine.id,
          delta: JSON.parse(mine.content) as ExcalidrawSceneDeltaBlock,
          updatedAt: mine.updatedAt,
        })
      } catch {
        // Unparseable delta — nothing to offer, and nothing to be gained by
        // putting a broken banner in front of the drawing.
        setRecoverableAnnotations(null)
      }
    })()
    return () => { cancelled = true }
  }, [isExcalidrawDoc, path])

  const restoreAnnotations = useCallback(() => {
    const recovery = recoverableAnnotations
    const api = excalidrawApiRef.current
    if (!recovery || !api) return
    const baseline = api.getSceneElementsBlock() as unknown as ExcalidrawElementLikeBlock[]
    const restored = applyExcalidrawDeltaBlock(baseline, recovery.delta)
    if (!api.replaceSceneElementsBlock(restored)) {
      setSaveError('Could not restore the annotations into this canvas.')
      return
    }
    setHasExcalidrawChanges(true)
    setExcalidrawAutoSaveBlocked(false)
    setRecoverableAnnotations(null)
  }, [recoverableAnnotations])

  const discardAnnotations = useCallback(() => {
    const recovery = recoverableAnnotations
    if (!recovery) return
    setRecoverableAnnotations(null)
    void resolveDraftBlock(recovery.id)
  }, [recoverableAnnotations])


  const annotationRecoveryBlock = recoverableAnnotations ? (
    <div className="rounded-lg border border-warning-vivid/30 bg-warning-vivid/10 px-3 py-2 text-sm text-warning-strong">
      <div className="font-medium">Unsaved annotations recovered</div>
      <div className="mt-0.5 text-xs opacity-80">
        {recoverableAnnotations.delta.changed.length} element
        {recoverableAnnotations.delta.changed.length === 1 ? '' : 's'} from a session that ended
        before saving.
      </div>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={restoreAnnotations}
          className="rounded-md bg-warning-solid px-2.5 py-1 text-xs font-medium text-white hover:bg-warning-solid/90"
        >
          Restore them
        </button>
        <button
          type="button"
          onClick={discardAnnotations}
          className="rounded-md px-2.5 py-1 text-xs font-medium hover:bg-warning-vivid/20"
        >
          Discard
        </button>
      </div>
    </div>
  ) : null

  // Point the journal at this drawing as it stands on disk. Everything the
  // journal stores is measured against these elements, so recovery is "the
  // file, plus what you did to it".
  useEffect(() => {
    if (!isExcalidrawDoc || content === null) return
    const elements = parseExcalidrawSceneRawBlock(content)?.elements
    if (!elements) return
    excalidrawJournal.setBaseline(path, elements as unknown as ExcalidrawElementLikeBlock[])
  }, [content, excalidrawJournal, isExcalidrawDoc, path])

  const handleExcalidrawApiChange = useCallback((api: ExcalidrawCanvasApiBlock | null) => {
    excalidrawApiRef.current = api
    if (!isExcalidrawDoc) return
    preserveExcalidrawCrashMarkerOnUnmountRef.current = true
    if (excalidrawCrashMarkerClearTimeoutRef.current !== null) {
      window.clearTimeout(excalidrawCrashMarkerClearTimeoutRef.current)
      excalidrawCrashMarkerClearTimeoutRef.current = null
    }
    if (!api) {
      // A null arrives from two very different events, and this used to treat
      // them as one: the editor mounting before its API exists, and the editor
      // *unmounting* because the document was closed. `ExcalidrawDocumentBlock`
      // fires `onApiChange(null)` from an effect cleanup, so every clean exit
      // planted a fresh `editor_mounting` marker that nothing ever cleared —
      // and the next launch reported a crash that never happened.
      //
      // Whether the API ever attached is what separates them. Attached then
      // gone means the editor stabilised and is now closing normally; never
      // attached means we really are mid-mount, which is the state worth
      // recording. Confirmed against a session on 2026-08-22 that reported a
      // crash with no jetsam kill and a cleanly saved file.
      const decision = excalidrawMarkerActionBlock({
        hasApi: false,
        everAttached: excalidrawApiEverAttachedRef.current,
      })
      if (decision.action === 'clear') {
        excalidrawApiEverAttachedRef.current = false
        preserveExcalidrawCrashMarkerOnUnmountRef.current = false
        clearExcalidrawCrashMarkerBlock()
        return
      }
      markExcalidrawCrashStageBlock(path, decision.stage)
      return
    }
    excalidrawApiEverAttachedRef.current = true
    markExcalidrawCrashStageBlock(path, 'api_attached')
    excalidrawCrashMarkerClearTimeoutRef.current = window.setTimeout(() => {
      preserveExcalidrawCrashMarkerOnUnmountRef.current = false
      clearExcalidrawCrashMarkerBlock()
      excalidrawCrashMarkerClearTimeoutRef.current = null
    }, 2500)
  }, [isExcalidrawDoc, path])

  const revertMarkdownToEditBaseline = useCallback(async () => {
    if (markdownCancelRevertInFlightRef.current) return
    const baseline = markdownEditBaselineRef.current
    if (!baseline || isExcalidrawDoc) return

    markdownCancelRevertInFlightRef.current = true
    try {
      let attempts = 0
      while (markdownSaveInFlightRef.current && attempts < 800) {
        await new Promise<void>((resolve) => {
          window.setTimeout(() => resolve(), 25)
        })
        attempts += 1
      }

      const latestBaseline = markdownEditBaselineRef.current
      if (!latestBaseline) return

      const current = await readMarkdownDocument(path)
      if (current.content === latestBaseline.content) {
        setContent(current.content)
        setBaseMtime(current.mtime)
        setBaseCtime(current.ctime)
        setBaseHash(current.hash)
        setSizeBytes(current.size)
        setDraft('')
        return
      }

      const result = await saveMarkdownDocument({
        path,
        content: latestBaseline.content,
        baseMtime: current.mtime,
        baseHash: current.hash,
        baseContent: current.content,
      })
      setContent(latestBaseline.content)
      setBaseMtime(result.mtime)
      setBaseCtime(result.ctime)
      setBaseHash(result.hash)
      setSizeBytes(result.size)
      setDraft('')
      setNavigationError(null)
      setSaveError(null)
      setConflict(null)
    } catch (err) {
      setNavigationError(err instanceof Error ? `Cancel restore failed: ${err.message}` : 'Cancel restore failed.')
    } finally {
      markdownCancelRevertInFlightRef.current = false
    }
  }, [isExcalidrawDoc, path])

  const startEditing = () => {
    if (loading || error || isLinkedDocument) return
    if (isExcalidrawDoc) {
      preserveExcalidrawCrashMarkerOnUnmountRef.current = true
      markExcalidrawCrashStageBlock(path, 'edit_requested')
    }
    setViewMindmapPanelOpen(false)
    setMode('edit')
    setDraft(isExcalidrawDoc ? '' : (content ?? ''))
    markdownEditBaselineRef.current = isExcalidrawDoc
      ? null
      : { content: content ?? '' }
    setShowAiPanel(false)
    setSaveError(null)
    setNavigationError(null)
    setConflict(null)
    setHasExcalidrawChanges(false)
    setExcalidrawImmersive(isExcalidrawDoc)
    excalidrawSceneRef.current = null
    excalidrawApiRef.current = null
    ignoreInitialExcalidrawChangeRef.current = true
  }

  const cancelEditing = () => {
    if (excalidrawCrashMarkerClearTimeoutRef.current !== null) {
      window.clearTimeout(excalidrawCrashMarkerClearTimeoutRef.current)
      excalidrawCrashMarkerClearTimeoutRef.current = null
    }
    preserveExcalidrawCrashMarkerOnUnmountRef.current = false
    clearExcalidrawCrashMarkerBlock()
    setMode('view')
    setSaveError(null)
    setConflict(null)
    setShowAiPanel(false)
    setAutoSaving(false)
    setNavigationError(null)
    setHasExcalidrawChanges(false)
    setExcalidrawImmersive(false)
    excalidrawSceneRef.current = null
    ignoreInitialExcalidrawChangeRef.current = true
    if (!isExcalidrawDoc) {
      void revertMarkdownToEditBaseline()
    }
  }

  const useLatestConflictVersion = () => {
    if (!conflict) return
    preserveExcalidrawCrashMarkerOnUnmountRef.current = false
    clearExcalidrawCrashMarkerBlock()
    setContent(conflict.currentContent)
    setDraft(isExcalidrawDoc ? '' : conflict.currentContent)
    setBaseMtime(conflict.currentMtime)
    setBaseHash(conflict.currentHash)
    setSaveError(null)
    setConflict(null)
    setHasExcalidrawChanges(false)
    setExcalidrawImmersive(false)
    excalidrawSceneRef.current = null
    ignoreInitialExcalidrawChangeRef.current = true
  }

  const saveMarkdownDraft = useCallback(async (_reason: 'auto' | 'manual' = 'manual'): Promise<boolean> => {
    if (markdownSaveInFlightRef.current) return markdownSavePromiseRef.current ?? false
    if (isExcalidrawDoc || content === null || baseMtime === null) return false
    if (draft === content) return true

    const draftToSave = draft
    const savePromise = (async () => {
      markdownSaveInFlightRef.current = true
      setSaveError(null)
      setConflict(null)
      try {
        const result = await saveMarkdownDocument({
          path,
          content: draftToSave,
          baseMtime,
          baseHash,
          baseContent: content,
        })
        setContent(draftToSave)
        setBaseMtime(result.mtime)
        setBaseCtime(result.ctime)
        setBaseHash(result.hash)
        setSizeBytes(result.size)
        // Keep cancel baseline aligned with the latest persisted draft, including auto-saves.
        markdownEditBaselineRef.current = { content: draftToSave }
        setLastSavedAt(Date.now())
        onSaved?.(result)
        return true
      } catch (err) {
        if (err instanceof MarkdownDocumentConflictError) {
          setConflict(err)
          setSaveError(err.message)
        } else {
          setSaveError(err instanceof Error ? err.message : 'Failed to save file')
        }
        return false
      } finally {
        markdownSaveInFlightRef.current = false
        markdownSavePromiseRef.current = null
      }
    })()

    markdownSavePromiseRef.current = savePromise
    return savePromise
  }, [baseHash, baseMtime, content, draft, isExcalidrawDoc, onSaved, path])

  // Write whatever is unsaved now, text or drawing. False means it is still
  // only in memory (and the journal), so nothing may leave editing.
  const flushEdits = async (): Promise<boolean> => {
    if (baseMtime === null) return false
    if (isExcalidrawDoc) {
      if (!hasExcalidrawChanges) return true
      excalidrawSaveOkRef.current = false
      await handleSaveRef.current('explicit')
      return excalidrawSaveOkRef.current
    }
    setSaving(true)
    try {
      return await saveMarkdownDraft('manual')
    } finally {
      setSaving(false)
    }
  }

  // Done = save, then back to the reading view. (`cancelEditing` after a
  // successful flush only switches the mode — the baseline is the saved text.)
  const finishEditing = async () => {
    if (await flushEdits()) cancelEditing()
  }

  // ✕ always closes the note, from either view. It used to mean "leave
  // editing" while editing and "close" otherwise — two clicks, two meanings,
  // and in manual mode a silent discard (2026-10-28).
  const closeDocument = async () => {
    if (isEditing && baseMtime !== null && !(await flushEdits())) return
    onClose?.()
  }

  // Escape leaves editing (flushes the draft first, so no work is lost). We
  // defer to any handler that already consumed the key — notably CodeMirror's
  // own Escape that closes its find panel (marks the event defaultPrevented).
  const finishEditingRef = useRef(finishEditing)
  finishEditingRef.current = finishEditing
  useEffect(() => {
    if (!active || mode !== 'edit' || isExcalidrawDoc) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      event.preventDefault()
      void finishEditingRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, mode, isExcalidrawDoc])

  const handleSave = async (trigger: ExcalidrawSaveTriggerBlock = 'explicit') => {
    if (baseMtime === null) return
    if (!isExcalidrawDoc) {
      setSaving(true)
      const didSave = await saveMarkdownDraft('manual')
      setSaving(false)
      if (didSave) triggerManualSaveFeedback()
      return
    }
    if (!hasChanges) return

    let didSave = false
    setSaving(true)
    setSaveError(null)
    setConflict(null)

    try {
      if (content === null) return
      const sceneForSave = excalidrawSceneRef.current ?? (() => {
        const api = excalidrawApiRef.current
        if (!api) return null
        return {
          elements: api.getSceneElementsBlock() as unknown[],
          appState: api.getAppStateBlock(),
          files: api.getFilesBlock(),
        } satisfies ParsedExcalidrawScene
      })()
      if (!sceneForSave) return

      // Refuse to write a drawing that lost most of itself. The elements above
      // can come from `api.getSceneElementsBlock()`, and `api_attached` is
      // exactly the stage the app has been observed dying at on iPad — API
      // attached, scene not necessarily populated. See
      // docs/contracts/DURABILITY.md.
      //
      // Counted once per document open, then carried forward from our own
      // writes. Re-parsing here would put a multi-megabyte `JSON.parse` on
      // every auto-save — 4.59M characters for the drawing this guard was
      // written for — on the device that is already running out of memory.
      if (excalidrawBaselineCountRef.current === null) {
        const parsed = parseExcalidrawSceneRawBlock(content)
        excalidrawBaselineCountRef.current = parsed?.elements.length ?? 0
        excalidrawBaselineTextCharsRef.current = excalidrawTextCharsBlock(
          (parsed?.elements ?? []) as ReadonlyArray<{ type?: unknown; text?: unknown }>,
        )
      }
      const baselineElementCount = excalidrawBaselineCountRef.current
      const nextTextChars = excalidrawTextCharsBlock(
        sceneForSave.elements as ReadonlyArray<{ type?: unknown; text?: unknown }>,
      )
      const verdict = excalidrawSaveGuardBlock({
        baselineElementCount,
        nextElementCount: sceneForSave.elements.length,
        baselineTextChars: excalidrawBaselineTextCharsRef.current ?? undefined,
        nextTextChars,
        trigger,
      })
      if (!verdict.allow) {
        setSaveError(verdict.reason)
        if (trigger === 'auto') setExcalidrawAutoSaveBlocked(true)
        // Deliberately leaves `hasExcalidrawChanges` set: the scene in memory
        // still differs from disk, and clearing the flag here would mean a
        // later, correct save never fires.
        return
      }

      await yieldToNextFrame()
      // Already loaded: the canvas this scene came from runs on the same module.
      const { serializeExcalidrawScene } = await import('@/services/lego_blocks/integrations/excalidrawFileBlock')
      const contentToSave = serializeExcalidrawScene(content, sceneForSave)
      if (contentToSave === content) {
        setHasExcalidrawChanges(false)
        excalidrawSaveOkRef.current = true
        return
      }

      const result = await saveMarkdownDocument({
        path,
        content: contentToSave,
        baseMtime,
        baseHash,
        baseContent: content,
      })
      excalidrawBaselineCountRef.current = sceneForSave.elements.length
      excalidrawBaselineTextCharsRef.current = nextTextChars
      // The write landed, so the journalled delta is accounted for.
      excalidrawJournal.resolve()
      const reloaded = await readMarkdownDocument(path, { includeHash: false })
      setContent(reloaded.content)
      setDraft('')
      setBaseMtime(reloaded.mtime)
      setBaseCtime(reloaded.ctime)
      setBaseHash(reloaded.hash)
      setSizeBytes(reloaded.size)
      setHasExcalidrawChanges(false)
      excalidrawSceneRef.current = null
      preserveExcalidrawCrashMarkerOnUnmountRef.current = false
      clearExcalidrawCrashMarkerBlock()
      ignoreInitialExcalidrawChangeRef.current = true
      onSaved?.(result)
      setLastSavedAt(Date.now())
      didSave = true
    } catch (err) {
      if (err instanceof MarkdownDocumentConflictError) {
        setConflict(err)
        setSaveError(err.message)
      } else {
        setSaveError(err instanceof Error ? err.message : 'Failed to save file')
      }
    } finally {
      setSaving(false)
    }
    if (didSave) {
      excalidrawSaveOkRef.current = true
      triggerManualSaveFeedback()
    }
  }
  handleSaveRef.current = handleSave

  const commitHeaderRename = useCallback(async () => {
    if (!isEditing || !canRenameInHeader || renaming) return
    const nextName = filenameDraft.trim()
    if (!nextName || nextName === filename) {
      setFilenameDraft(filename)
      setIsHeaderRenameActive(false)
      return
    }

    setRenaming(true)
    setRenameError(null)
    try {
      const nextPath = await renameVaultPathOrch(path, nextName)
      setFilenameDraft(nextPath.split('/').pop() || nextPath)
      setIsHeaderRenameActive(false)
      dispatchGlobalSyncRefreshBlock({ source: 'unknown', requestedAt: Date.now(), vaultSyncAttempted: false, vaultSyncSucceeded: false })
      if (onOpenPathForEdit) onOpenPathForEdit(nextPath)
      else if (onOpenPath) onOpenPath(nextPath)
    } catch (err) {
      setFilenameDraft(filename)
      setRenameError(err instanceof Error ? err.message : 'Failed to rename file')
    } finally {
      setRenaming(false)
    }
  }, [canRenameInHeader, filename, filenameDraft, isEditing, onOpenPath, onOpenPathForEdit, path, renaming])

  const startHeaderRename = useCallback(() => {
    if (!isEditing || !canRenameInHeader || renaming) return
    setFilenameDraft(filename)
    setRenameError(null)
    setIsHeaderRenameActive(true)
  }, [canRenameInHeader, filename, isEditing, renaming])

  useEffect(() => {
    if (!isEditing || isExcalidrawDoc || loading || error || baseMtime === null) return
    if (!hasTextChanges || saving || autoSaving || conflict) return

    const timeoutId = window.setTimeout(() => {
      setAutoSaving(true)
      void saveMarkdownDraft('auto').finally(() => {
        setAutoSaving(false)
      })
    }, 900)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [
    baseMtime,
    conflict,
    error,
    hasTextChanges,
    isEditing,
    isExcalidrawDoc,
    loading,
    saveMarkdownDraft,
    saving,
    autoSaving,
  ])

  useEffect(() => {
    if (!isEditing || !isExcalidrawDoc || loading || error || baseMtime === null) return
    if (!hasExcalidrawChanges || saving || conflict) return
    if (excalidrawAutoSaveBlocked) return

    const timeoutId = window.setTimeout(() => {
      void handleSaveRef.current('auto')
    }, 2000)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [
    baseMtime,
    conflict,
    error,
    excalidrawAutoSaveBlocked,
    hasExcalidrawChanges,
    isEditing,
    isExcalidrawDoc,
    loading,
    saving,
  ])


  const handleOpenInSystem = useCallback(() => {
    if (!canOpenInSystem) return
    setNavigationError(null)
    void openVaultPathInSystemOrch(path).catch((err) => {
      setNavigationError(err instanceof Error ? err.message : 'Failed to open file in system file manager')
    })
  }, [canOpenInSystem, path])

  const headerMenuEntries = useMemo<ContextMenuEntryBlock[]>(() => [
    {
      key: 'open-obsidian',
      label: 'Open in Obsidian',
      onClick: () => { window.location.assign(obsidianUrl) },
    },
    {
      key: 'open-system',
      label: `Open in ${openInSystemButtonLabel}`,
      disabled: !canOpenInSystem,
      onClick: handleOpenInSystem,
    },
    {
      key: 'open-default-app',
      label: 'Open With Default App',
      disabled: !canOpenInSystem,
      onClick: () => {
        setNavigationError(null)
        void openVaultPathWithDefaultAppOrch(path).catch((err) => {
          setNavigationError(err instanceof Error ? err.message : 'Failed to open file in default app')
        })
      },
    },
    { key: 'sep-open', kind: 'separator' },
    {
      key: 'open-tab',
      label: 'Open in New Tab',
      onClick: () => { openFileInNewTabOrch(path) },
    },
    // A phone has one window.
    ...(isIosPhone ? [] : [{
      key: 'open-window',
      label: 'Open in New Window',
      onClick: () => { openFileInNewWindowOrch(path) },
    }]),
    { key: 'sep-copy', kind: 'separator' },
    {
      key: 'copy-abs',
      label: 'Copy Absolute Path',
      disabled: getAbsolutePathForClipboardOrch(path) === null,
      onClick: () => {
        const absolute = getAbsolutePathForClipboardOrch(path)
        if (absolute) void navigator.clipboard.writeText(absolute)
      },
    },
    {
      key: 'copy-rel',
      label: 'Copy Relative Path',
      onClick: () => { void navigator.clipboard.writeText(normalizeVaultRelPathBlock(path)) },
    },
  ], [obsidianUrl, openInSystemButtonLabel, canOpenInSystem, handleOpenInSystem, path, isIosPhone])

  if (!active) {
    return <div className={cn('h-full min-h-0 bg-card', className)} aria-hidden="true" />
  }

  const loadingLines = (
    <div className="space-y-3">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="h-4 animate-pulse rounded bg-muted/40" style={{ width: `${60 + Math.random() * 40}%` }} />
      ))}
    </div>
  )

  return (
    <div
      ref={readingSurfaceRef}
      className={cn(
        // ts-md-viewer-root: a stable hook for surface-level padding
        // overrides from index.css.
        'ts-md-viewer-root flex h-full min-h-0 flex-col bg-card',
        // An HTML page has its own background, so the gutter that is
        // invisible around a white note frames it in white. The page runs to
        // the pane's edges instead (the pane clips its rounded corners) and
        // the header alone keeps the inset.
        // The phone's header sits right under the status bar, as a navigation bar does.
        htmlRunsToEdges ? (besideSidebar ? 'py-0 pl-2 pr-0' : 'p-0') : isIosPhone ? 'px-2 pb-2 pt-0' : 'p-2',
        className,
      )}
      data-prevent-sheet-escape={isEditing ? 'true' : undefined}
    >
      <div className="relative min-h-0 flex-1">
        {hideTopBarInView && !headerPeek.peeking && (
          <div aria-hidden="true" className="absolute inset-x-0 top-0 z-50 h-2" {...headerPeek.zoneProps} />
        )}
        {findBarOpen && (
          <div className="absolute right-4 z-50" style={{ top: findBarTop }}>
            <NoteFindBarBlock
              value={findText ?? searchWords.join(' ')}
              onChange={setFindText}
              count={findQuery ? (findMatches?.count ?? null) : 0}
              current={findMatches?.current ?? -1}
              emptyLabel={findText === null ? 'not in the text' : 'no matches'}
              onStep={stepFind}
              onClose={closeFind}
              focusKey={findFocusKey}
            />
          </div>
        )}
        <div
          ref={contentScrollRef}
          onScroll={(e) => {
            // Direction with hysteresis, as the PDF reader does it: hide after a
            // deliberate 24px run down, reveal after 12px up. A per-event flip
            // toggled on trackpad jitter and momentum tails.
            const top = (e.target as HTMLDivElement).scrollTop
            const delta = top - lastScrollTopRef.current
            lastScrollTopRef.current = top
            if (delta === 0) return
            if (top <= 4) {
              scrollRunRef.current = 0
              setIsHeaderHidden(false)
              return
            }
            const run = scrollRunRef.current
            scrollRunRef.current = Math.sign(delta) === Math.sign(run) ? run + delta : delta
            if (scrollRunRef.current >= 24) setIsHeaderHidden(true)
            else if (scrollRunRef.current <= -12) setIsHeaderHidden(false)
          }}
          className={cn(
            'relative h-full min-h-0 p-0',
            // overflow-x must be pinned: overflow-y-auto alone computes
            // overflow-x from visible to auto, making the pane horizontally
            // pannable on iOS (elastic "website wiggle") the moment any
            // content overflows by a pixel. touch-action pan-y drops
            // horizontal touch pans at this level entirely; inner scrollers
            // (code blocks, tables, CM6) still pan-x fine — touch-action on
            // an ancestor above the scroller doesn't constrain it.
            // An HTML page is its own scroller (like the Excalidraw canvas):
            // letting this pane scroll too stacks a second scrollbar on it.
            (isExcalidrawDoc || isHtmlDoc) && !isEditing ? 'flex flex-col overflow-hidden' : (isExcalidrawDoc ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden [touch-action:pan-y]'),
          )}
        >
          <MarkdownDocumentHeaderBlock
            headerHeight={headerHeight}
            besideSidebar={besideSidebar}
            breadcrumb={breadcrumb}
            canRenameInHeader={canRenameInHeader}
            chromeContainerRef={chromeContainerRef}
            closeDocument={closeDocument}
            commitHeaderRename={commitHeaderRename}
            error={error}
            filename={filename}
            filenameDraft={filenameDraft}
            finishEditing={finishEditing}
            frontmatterMeta={frontmatterMeta}
            handleSave={handleSave}
            headerMenuEntries={headerMenuEntries}
            headerPeek={headerPeek}
            headerRenameInputRef={headerRenameInputRef}
            hideTopBarInView={hideTopBarInView}
            htmlHeaderCollapses={htmlHeaderCollapses}
            htmlRunsToEdges={htmlRunsToEdges}
            isEditing={isEditing}
            isExcalidrawDoc={isExcalidrawDoc}
            isExternalDocument={isExternalDocument}
            isHeaderHidden={isHeaderHidden}
            isHeaderRenameActive={isHeaderRenameActive}
            isIosPhone={isIosPhone}
            isLinkedDocument={isLinkedDocument}
            lastSavedAt={lastSavedAt}
            loading={loading}
            longPressToEditActive={longPressToEditActive}
            memorizedSessions={memorizedSessions}
            meta={meta}
            onClose={onClose}
            onOpenAsNotebook={onOpenAsNotebook}
            phoneContentsOpen={phoneContentsOpen}
            onTogglePhoneContents={() => setPhoneContentsOpen(open => !open)}
            path={path}
            renameError={renameError}
            renaming={renaming}
            saveConfirmToken={saveConfirmToken}
            saveStatus={saveStatus}
            saving={saving}
            setDraftFrontmatterYaml={setDraftFrontmatterYaml}
            setExcalidrawImmersive={setExcalidrawImmersive}
            setFilenameDraft={setFilenameDraft}
            setIsHeaderRenameActive={setIsHeaderRenameActive}
            setRenameError={setRenameError}
            setSaveConfirmToken={setSaveConfirmToken}
            setShowMeta={setShowMeta}
            showCloseButton={showCloseButton}
            showMeta={showMeta}
            startEditing={startEditing}
            startHeaderRename={startHeaderRename}
          />

          {loading && (
            <div className={cn(shouldPadViewerContent && 'px-6 py-5')}>{loadingLines}</div>
          )}

          {error && (
            <div className={cn('text-sm text-destructive-strong', shouldPadViewerContent && 'px-6 py-5')}>{error}</div>
          )}

          {linkPreview.card}

          {!loading && !error && navigationError && (
            <div className={cn(isIosPhone ? 'px-3 pt-2.5' : 'px-6 pt-4')}>
              <div className="rounded-lg border border-destructive-vivid/30 bg-destructive-vivid/10 px-3 py-2 text-sm text-destructive-strong">
                {navigationError}
              </div>
            </div>
          )}

          {!loading && !error && content !== null && !isEditing && isExcalidrawDoc && (
            <ExcalidrawDocumentBlock content={content} filePath={path} onOpenPath={openLinkedPath} onViewportSamplerChange={handleCanvasViewportSampler} className="flex-1 min-h-0" />
          )}

          {!loading && !error && content !== null && !isEditing && !isExcalidrawDoc && isHtmlDoc && (
            <HtmlDocumentBlock html={displayContent} path={path} active={active} onChromeHiddenChange={setIsHeaderHidden} className="min-h-0 flex-1" />
          )}

          {!loading && !error && content !== null && !isEditing && !isExcalidrawDoc && !isHtmlDoc && isCodeDoc && (
            <div
              className={cn(isIosPhone ? 'px-2 py-3' : 'px-4 py-5')}
              onPointerDown={handleViewPointerDown}
              onPointerMove={handleViewPointerMove}
              onPointerUp={clearLongPressTimer}
              onPointerCancel={clearLongPressTimer}
              onPointerLeave={clearLongPressTimer}
            >
              <Suspense fallback={loadingLines}>
                <CodeDocumentViewBlock content={content} path={path} colorMode={resolvedColorMode === 'dark' ? 'dark' : 'light'} />
              </Suspense>
            </div>
          )}

          {!loading && !error && content !== null && !isEditing && !isExcalidrawDoc && !isHtmlDoc && !isCodeDoc && (
            <MarkdownDocumentViewPaneBlock
              editorSettings={editorSettings}
              clearLongPressTimer={clearLongPressTimer}
              contentScrollRef={contentScrollRef}
              countsAsReading={countsAsReading}
              displayContent={displayContent}
              handleViewPointerDown={handleViewPointerDown}
              handleViewPointerMove={handleViewPointerMove}
              headerHeight={headerHeight}
              hideTopBarInView={hideTopBarInView}
              isHeaderHidden={isHeaderHidden}
              isIosPhone={isIosPhone}
              phoneStripFolded={isIosPhone && !phoneContentsOpen}
              isLinkedDocument={isLinkedDocument}
              markdownComponents={markdownComponents}
              markdownRehypePlugins={markdownRehypePlugins}
              markdownRemarkPlugins={markdownRemarkPlugins}
              path={path}
              pendingFullRender={pendingFullRender}
              readingTextRef={readingTextRef}
              readingTextSource={readingTextSource}
              renderedViewMarkdown={renderedViewMarkdown}
              scrollViewToHeading={scrollViewToHeading}
              setReadingTextElement={setReadingTextElement}
              setViewMindmapPanelOpen={setViewMindmapPanelOpen}
              shouldRelaxWhitespacePreservation={shouldRelaxWhitespacePreservation}
              supportsMindmap={supportsMindmap}
              viewMindmapPanelOpen={viewMindmapPanelOpen}
              viewerStripRef={viewerStripRef}
            />
          )}

        {!loading && !error && content !== null && isEditing && isExcalidrawDoc && !excalidrawImmersive && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border/50 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
              Full Excalidraw tool surface is enabled in edit mode.
            </div>
            <ExcalidrawDocumentBlock
              content={excalidrawEditorContent}
              editable
              onSceneChange={handleExcalidrawSceneChange}
              onApiChange={handleExcalidrawApiChange}
              filePath={path}
              onOpenPath={openLinkedPath}
              onViewportSamplerChange={handleCanvasViewportSampler}
              className="h-[52vh] sm:h-[60vh] lg:h-[72vh]"
            />
            {annotationRecoveryBlock}
            {saveError && (
              <div className="rounded-lg border border-destructive-vivid/30 bg-destructive-vivid/10 px-3 py-2 text-sm text-destructive-strong">
                {saveError}
              </div>
            )}

            {conflict && (
              <button
                onClick={useLatestConflictVersion}
                className="rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-muted"
              >
                Load latest file version
              </button>
            )}
          </div>
        )}

        {!loading && !error && content !== null && isEditing && isExcalidrawDoc && excalidrawImmersive && (
          <ExcalidrawImmersiveEditBlock
            annotationRecoveryBlock={annotationRecoveryBlock}
            excalidrawEditorContent={excalidrawEditorContent}
            filename={filename}
            finishEditing={finishEditing}
            handleCanvasViewportSampler={handleCanvasViewportSampler}
            handleExcalidrawApiChange={handleExcalidrawApiChange}
            handleExcalidrawSceneChange={handleExcalidrawSceneChange}
            isElectronSurface={isElectronSurface}
            isIosSurface={isIosSurface}
            lastSavedAt={lastSavedAt}
            openLinkedPath={openLinkedPath}
            path={path}
            saveStatus={saveStatus}
            saving={saving}
            setExcalidrawImmersive={setExcalidrawImmersive}
          />
        )}

        {!loading && !error && content !== null && isEditing && !isExcalidrawDoc && (
          <MarkdownDocumentEditPaneBlock
            autoSaving={autoSaving}
            bodyEditorRef={bodyEditorRef}
            conflict={conflict}
            displayDraft={displayDraft}
            draftFrontmatter={draftFrontmatter}
            findCapable={findCapable}
            findQuery={findQuery}
            handleApplyStewardSuggestion={handleApplyStewardSuggestion}
            handleSave={handleSave}
            isExcalidrawDoc={isExcalidrawDoc}
            isIosPhone={isIosPhone}
            layout={layout}
            loading={loading}
            normalizePathForCompare={normalizePathForCompare}
            openFind={openFind}
            openLinkedPath={openLinkedPath}
            openRelatedThoughtPath={openRelatedThoughtPath}
            path={path}
            pendingEditCaretHintRef={pendingEditCaretHintRef}
            reportEditFindMatches={reportEditFindMatches}
            saveError={saveError}
            saving={saving}
            setDraft={setDraft}
            setSaveConfirmToken={setSaveConfirmToken}
            setShowAiPanel={setShowAiPanel}
            showAiPanel={showAiPanel}
            typographyProfile={typographyProfile}
            useLatestConflictVersion={useLatestConflictVersion}
          />
        )}

        </div>

        {!loading && !error && content !== null && !isExcalidrawDoc && !pendingFullRender && showMiniNavRail && (
          <MarkdownMiniNavBlock
            content={isEditing ? displayDraft : viewMarkdown}
            container={contentScrollRef.current}
            useRenderedHeadings={!isEditing}
            renderRootSelector="[data-markdown-nav-root]"
            aiTouch={miniNavAiTouch}
            className="fixed right-4 top-1/2 z-30 h-[42vh] max-h-[480px] min-h-[180px] -translate-y-1/2"
          />
        )}
      </div>
    </div>
  )
}




function MarkdownDocumentBlock(props: MarkdownDocumentBlockProps) {
  if (isUrlShortcutPathBlock(props.path)) {
    return (
      <UrlDocumentBlock
        path={props.path}
        suspended={props.active === false}
        onClose={props.onClose}
        showCloseButton={props.showCloseButton}
        className={props.className}
      />
    )
  }
  if (isTableDocumentPathBlock(props.path)) {
    return (
      <Suspense fallback={<DocumentKindLoadingBlock className={props.className} />}>
        <TableDocumentBlock
          path={props.path}
          initialMode={props.initialMode}
          onSaved={props.onSaved}
          onOpenPath={props.onOpenPath}
          onOpenPathForEdit={props.onOpenPathForEdit}
          onClose={props.onClose}
          showCloseButton={props.showCloseButton}
          className={props.className}
        />
      </Suspense>
    )
  }
  if (isGoogleDocDocumentPathBlock(props.path)) {
    return (
      <GoogleDocDocumentBlock
        path={props.path}
        initialMode={props.initialMode}
        onSaved={props.onSaved}
        onClose={props.onClose}
        showCloseButton={props.showCloseButton}
        className={props.className}
      />
    )
  }
  if (isImageDocumentPathBlock(props.path)) {
    return (
      <ImageDocumentRuntimeBlock
        path={props.path}
        initialMode={props.initialMode}
        onSaved={props.onSaved}
        onOpenPath={props.onOpenPath}
        onOpenPathForEdit={props.onOpenPathForEdit}
        onClose={props.onClose}
        showCloseButton={props.showCloseButton}
        className={props.className}
      />
    )
  }
  if (isPdfDocumentPathBlock(props.path) || isEpubDocumentPathBlock(props.path)) {
    return (
      <Suspense fallback={<DocumentKindLoadingBlock className={props.className} />}>
        <ReaderDocumentRuntimeBlock
          path={props.path}
          format={isEpubDocumentPathBlock(props.path) ? 'epub' : 'pdf'}
          active={props.active}
          countsAsReading={props.countsAsReading}
          topBarHidden={props.topBarHidden}
          initialMode={props.initialMode}
          onSaved={props.onSaved}
          onOpenPath={props.onOpenPath}
          onOpenPathForEdit={props.onOpenPathForEdit}
          onClose={props.onClose}
          showCloseButton={props.showCloseButton}
          className={props.className}
        />
      </Suspense>
    )
  }
  if (isUnsupportedFilePathBlock(props.path)) {
    return (
      <UnsupportedFileDocumentRuntimeBlock
        path={props.path}
        initialMode={props.initialMode}
        onSaved={props.onSaved}
        onOpenPath={props.onOpenPath}
        onOpenPathForEdit={props.onOpenPathForEdit}
        onClose={props.onClose}
        showCloseButton={props.showCloseButton}
        className={props.className}
      />
    )
  }
  return <MarkdownTextDocumentRuntimeBlock {...props} />
}

export default memo(MarkdownDocumentBlock)
