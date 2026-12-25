// The one editor for notes and text files: CodeMirror, and what is around it. This
// file sets it up and puts the parts together; each part has a file of its own:
//   its text, between the page and CodeMirror   useEditorTextBlock
//   how it looks                                richEditorThemeBlock
//   the `/` menu, the `[[` list                 useEditorSlashMenuBlock, useWikilinkPickerBlock
//   an AI suggestion reviewed in the text       useInlineDiffReviewBlock, inlineDiffWidgetBlock
//   what CodeMirror is given                    useRichEditorExtensionsBlock
//   find; undo, format, jump; live preview     useEditorFindBlock, useEditorActionsBlock, richEditorExtensionsBlock
//   the AI panel, the bars, the right-click menu  Editor…Block.tsx
// The rules: docs/contracts/EDITOR.md.

import { Suspense, forwardRef, lazy, memo, useCallback, useImperativeHandle, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type ForwardedRef, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import CodeMirror from '@uiw/react-codemirror'

import { useAiAssistRuntimeBlock } from '@/components/lego_blocks/hooks/integrations/useAiAssistRuntimeBlock'
import { useEditorActionsBlock } from '@/components/lego_blocks/hooks/shared/useEditorActionsBlock'
import { useEditorFindBlock } from '@/components/lego_blocks/hooks/shared/useEditorFindBlock'
import { useEditorSlashMenuBlock } from '@/components/lego_blocks/hooks/shared/useEditorSlashMenuBlock'
import { useEditorTextBlock } from '@/components/lego_blocks/hooks/shared/useEditorTextBlock'
import { useInlineDiffReviewBlock } from '@/components/lego_blocks/hooks/shared/useInlineDiffReviewBlock'
import { usePasteAsTableBlock } from '@/components/lego_blocks/hooks/shared/usePasteAsTableBlock'
import { useRichEditorExtensionsBlock, type RichEditorLookBlock } from '@/components/lego_blocks/hooks/shared/useRichEditorExtensionsBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useWikilinkPickerBlock } from '@/components/lego_blocks/hooks/shared/useWikilinkPickerBlock'
import type EditorAiPanel from '@/components/lego_blocks/integrations/EditorAiPanelBlock'
import EditorContextMenuBlock from '@/components/lego_blocks/integrations/EditorContextMenuBlock'
import EditorFormattingBarBlock from '@/components/lego_blocks/integrations/EditorFormattingBarBlock'
import EditorHeaderControlsBlock from '@/components/lego_blocks/integrations/EditorHeaderControlsBlock'
import EditorWikilinkPickerBlock from '@/components/lego_blocks/integrations/EditorWikilinkPickerBlock'
import MarkdownMindmapPanelBlock from '@/components/lego_blocks/integrations/MarkdownMindmapPanelLazyBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { isIphoneEditorRuntimeBlock } from '@/components/lego_blocks/units/editorCaretThemeBlock'
import { placeOfCursorHintBlock, type EditorCursorHintBlock } from '@/components/lego_blocks/units/editorCursorHintBlock'
import { resolveEditorLanguageBlock } from '@/components/lego_blocks/units/editorLanguageBlock'
import EditorSlashCommandMenuBlock from '@/components/lego_blocks/units/EditorSlashCommandMenuBlock'
import { stepFindMatchBlock } from '@/components/lego_blocks/units/findMatchLayerBlock'
import {
  FOCUS_KEYBOARD_INSET_VAR_BLOCK,
  type EditorTypographyProfileBlock,
} from '@/components/lego_blocks/units/iaTypographyProfileBlock'
import { cn } from '@/lib/utils'
import type { AiSettingsScope } from '@/services/lego_blocks/integrations/aiSettingsBlock'
import { readMarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import type { InlineTextDiffSessionBlock } from '@/services/lego_blocks/units/inlineTextDiffBlock'
import type { NoteFindQuery } from '@/services/lego_blocks/units/searchHighlightTermsBlock'
import type { StewardMetadataSuggestion } from '@/services/orchestrators/stewardMetadataOrch'

type EditorActions = ReturnType<typeof useEditorActionsBlock>

interface MarkdownRichEditorBlockProps {
  value: string
  onChange: (next: string, before?: () => string) => void // `before`: what the editor showed until now, which may be behind `value`
  /** Give this when `onChange` does not come back as `value` at every key. The editor then keeps its own
   *  text, and takes `value` in only when this number changes; in between `value` may lag behind the typing.
   *  Without it, `value` is the text, always. */
  valueTurn?: number
  /** Find-in-note: what to light up (undefined = this editor has no find —
   *  scratch editors and side panels keep CodeMirror's own). The note that
   *  owns the find bar passes the query, hears the matches back through
   *  `onFindMatches`, and takes ⌘F through `onFindRequest`. */
  findQuery?: NoteFindQuery | null
  onFindMatches?: (matches: { count: number; current: number }) => void
  onFindRequest?: () => void
  /** Cmd+S / Ctrl+S while the editor has focus. Bound inside CM6's keymap
   *  rather than on `window`, because the editor owns key handling when it is
   *  focused and a window listener is unreliable against it. See
   *  docs/contracts/DURABILITY.md. */
  onSaveRequest?: () => void
  currentPath?: string
  /** Pick the grammar from this path instead of currentPath, e.g. a note's YAML frontmatter edited as YAML. */
  languagePath?: string
  className?: string
  editorClassName?: string
  toolbarClassName?: string
  placeholder?: string
  compactMobile?: boolean
  /** When true the toolbar is always visible (legacy behavior). When false a toggle button is shown. Default: false. */
  toolbarAlwaysVisible?: boolean
  /** Portal target for the AI / Mindmap / formatting controls. When set, the
   *  editor renders no header row of its own and those buttons appear inside
   *  the given element instead — so a host with its own title bar (New Note)
   *  can gather all chrome on one line without forking this component. */
  headerControlsContainer?: HTMLElement | null
  /** How the AI / Mindmap / formatting controls lay themselves out. `'bar'` is
   *  the icon row that sits in a title bar. `'menu'` makes them labelled
   *  full-width rows for an overflow menu — which is where a phone puts them,
   *  since a 390px bar cannot hold them next to a filename. */
  headerControlsLayout?: 'bar' | 'menu'
  /** Whether Mindmap also sits among the header controls while the
   *  formatting toolbar is closed. The toolbar always carries it; a host whose
   *  title bar is crowded (New Note on desktop) can leave it there alone. */
  headerMindmap?: boolean
  /** Rendered-text snippets around a view-mode click; used to place the caret
   *  at the clicked spot when the editor mounts (best-effort text search). */
  initialCursorHint?: EditorCursorHintBlock | null
  /** ⌘/Ctrl-click on a link in the editor: wikilinks/relative paths resolve
   *  through this; external URLs open in the default browser. Shift adds
   *  open-in-new-tab. */
  onOpenWikilink?: (target: string, openInNewTab: boolean) => void
  /** When false, hide formatting toolbar controls entirely (useful for non-markdown text editing). Default: true. */
  enableFormattingToolbar?: boolean
  /** Enables built-in AI assist controls in the editor toolbar and panel. Default: true. */
  enableAiAssist?: boolean
  /** Optional controlled AI panel state. */
  aiPanelOpen?: boolean
  /** Initial AI panel open state for uncontrolled mode. Default: false. */
  defaultAiPanelOpen?: boolean
  /** Called whenever the AI panel open state changes. */
  onAiPanelOpenChange?: (open: boolean) => void
  /** AI settings scope used to resolve provider/model. Default: markdown_editor. */
  aiAssistScope?: AiSettingsScope
  /** AI telemetry/use-case identifier. Default: markdown.assist. */
  aiAssistUseCase?: string
  /** Optional helper text shown under AI assist actions. */
  aiAssistHelperText?: string
  /** Disables AI action buttons when true. */
  aiAssistDisabled?: boolean
  /** Enables AI steward section in AI panel. Default: true. */
  aiStewardEnabled?: boolean
  /** Source file path for steward proposal generation. Defaults to currentPath. */
  aiStewardFilePath?: string
  /** Optional apply handler used by AI steward Accept action. */
  onAiStewardApplySuggestion?: (suggestion: StewardMetadataSuggestion) => void | Promise<void>
  /** Enables related thoughts section in AI panel. Default: true. */
  relatedThoughtsEnabled?: boolean
  /** Optional source file path for related-thought matching. Defaults to aiStewardFilePath/currentPath. */
  relatedThoughtsSourceFilePath?: string
  /** Related-thought result limit. Default: 6. */
  relatedThoughtsLimit?: number
  /** Minimum characters before related-thought lookup runs. Default: 24. */
  relatedThoughtsMinChars?: number
  /** Called when user opens a related-thought result. */
  onRelatedThoughtOpenPath?: (path: string) => void
  /** Called when user opens a related-thought result in a new app tab. */
  onRelatedThoughtOpenPathInNewTab?: (path: string) => void
  /** Typography profile. `'default'` reads the global markdown editor settings
   *  (explorer behavior — do not change it). `'focus'` is the iA-Writer-style
   *  writing surface: Plex Mono, capped measure, dimmed syntax markers. Per
   *  instance on purpose so New Note can differ from the explorer. */
  typographyProfile?: EditorTypographyProfileBlock
  /** Focus profile only: bottom padding reserved for the on-screen keyboard,
   *  so the caret never sits under it on iOS. Applied as a CSS variable on the
   *  editor root, never as part of the CM6 extension set — see
   *  `FOCUS_KEYBOARD_INSET_VAR_BLOCK`. */
  focusKeyboardInsetPx?: number
  /** The editor is there and can take the focus: its code comes later than the page. */
  onReady?: () => void
}

export interface MarkdownRichEditorBlockHandle {
  /** Step through find-in-note matches (+1 next, -1 previous). */
  stepFind: (direction: 1 | -1) => void
  undo: () => void
  redo: () => void
  /** `atEnd`: after the text, unless the caret has been put somewhere already. */
  focus: (atEnd?: boolean) => void
}

/** Which grammar and which look a file gets. */
function useEditorLook(path: string, typographyProfile: EditorTypographyProfileBlock): RichEditorLookBlock {
  const { layout } = useUILayoutBlock()
  const isIphoneRuntime = useMemo(
    () => isIphoneEditorRuntimeBlock(layout),
    [layout.mode, layout.surface],
  )
  // One editor engine, per-file-type grammar: markdown files get the markdown
  // grammar + live-preview decorations, code files get real highlighting.
  const editorLanguage = useMemo(() => resolveEditorLanguageBlock(path), [path])
  // Live-preview markdown should LOOK like the document, not a code editor:
  // prose font + view-mode spacing, no gutters. Code files keep the editor feel.
  // Focus typography applies to markdown only — a code file in the New Note
  // tab should still look like code.
  const focusProfile = typographyProfile === 'focus' && editorLanguage.kind === 'markdown'
  const proseEditing = editorLanguage.kind === 'markdown'
    && readMarkdownEditorSettingsBlock().livePreviewSyntaxHiding
  // On the iPhone and iPad a note is written in the face it is read in; the Mac's writing page has its own.
  const readingFace = layout.surface === 'capacitor-ios' || (layout.mode === 'phone' && layout.surface !== 'electron')
  return { editorLanguage, isMarkdown: editorLanguage.kind === 'markdown', focusProfile, readingFace, proseEditing, isIphoneRuntime }
}

/** The AI panel's own open state, unless its host holds it. */
function useAiPanelOpen(controlledAiPanelOpen: boolean | undefined, defaultAiPanelOpen: boolean, onAiPanelOpenChange: ((open: boolean) => void) | undefined) {
  const [internalAiPanelOpen, setInternalAiPanelOpen] = useState(defaultAiPanelOpen)
  const setAiPanelOpen = useCallback((open: boolean) => {
    if (controlledAiPanelOpen === undefined) {
      setInternalAiPanelOpen(open)
    }
    onAiPanelOpenChange?.(open)
  }, [controlledAiPanelOpen, onAiPanelOpenChange])
  return [controlledAiPanelOpen ?? internalAiPanelOpen, setAiPanelOpen] as const
}

function useEditorHandle(ref: ForwardedRef<MarkdownRichEditorBlockHandle>, editorViewRef: RefObject<EditorView | null>, { undoEdit, redoEdit }: EditorActions) {
  useImperativeHandle(ref, () => ({
    stepFind: (direction: 1 | -1) => {
      const view = editorViewRef.current
      if (view) stepFindMatchBlock(view, direction)
    },
    undo: undoEdit,
    redo: redoEdit,
    focus: (atEnd) => {
      const view = editorViewRef.current
      if (atEnd && view?.state.selection.main.head === 0) view.dispatch({ selection: { anchor: view.state.doc.length }, scrollIntoView: true })
      view?.focus()
    },
  }))
}

/** Puts the caret where the page was clicked, and that line in the middle. */
function putCaretAt(view: EditorView, hint: EditorCursorHintBlock) {
  const anchor = placeOfCursorHintBlock(view.state.doc.toString(), hint)
  if (anchor === null) return
  view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: 'center' }) })
  view.focus()
}

type HeaderControlsProps = ComponentProps<typeof EditorHeaderControlsBlock>

/** The controls over the text, here or in the host's own bar, and the formatting bar they open. */
function EditorBars({ settings, panels, text, currentLine, actions }: {
  settings: MarkdownRichEditorBlockProps
  panels: { ai: HeaderControlsProps['ai']; mindmap: HeaderControlsProps['mindmap'] }
  text: string
  currentLine: number
  actions: EditorActions
}) {
  const { enableFormattingToolbar = true, toolbarClassName, compactMobile = false, toolbarAlwaysVisible = false, headerControlsContainer = null, headerControlsLayout = 'bar', headerMindmap = true } = settings
  const { undoEdit, redoEdit, applyPatch, jumpToHeadingLine } = actions
  const [toolbarOpen, setToolbarOpen] = useState(false)
  if (!enableFormattingToolbar) return null
  const showToolbar = toolbarAlwaysVisible || toolbarOpen
  const headerControlsBlock = !toolbarAlwaysVisible ? (
    <EditorHeaderControlsBlock
      ai={showToolbar ? null : panels.ai}
      mindmap={showToolbar || !headerMindmap ? null : panels.mindmap}
      formatting={{ isOpen: toolbarOpen, toggle: () => setToolbarOpen(prev => !prev) }}
      layout={headerControlsLayout}
      inHostBar={headerControlsContainer !== null}
    />
  ) : null

  return (
    <>
      {headerControlsBlock && (
        headerControlsContainer
          ? createPortal(headerControlsBlock, headerControlsContainer)
          : headerControlsBlock
      )}

      {showToolbar && (
        <EditorFormattingBarBlock
          text={text}
          currentLine={currentLine}
          compactMobile={compactMobile}
          className={toolbarClassName}
          applyPatch={applyPatch}
          onSelectHeading={jumpToHeadingLine}
          onUndo={undoEdit}
          onRedo={redoEdit}
          {...panels}
        />
      )}
    </>
  )
}

// With it come the related notes' table and the steward: 160 KB that writing does without.
const EditorAiPanelBlock = lazy(() => import('@/components/lego_blocks/integrations/EditorAiPanelBlock'))

/** The AI panel: help with the text, the steward, and related thoughts. */
function EditorAiPart({ settings, text, onTextChange, assist, review }: Pick<ComponentProps<typeof EditorAiPanel>, 'text' | 'onTextChange' | 'assist' | 'review'> & { settings: MarkdownRichEditorBlockProps }) {
  const {
    currentPath = '', aiAssistHelperText, aiAssistDisabled = false,
    aiStewardEnabled = true, aiStewardFilePath, onAiStewardApplySuggestion,
    relatedThoughtsEnabled = true, relatedThoughtsSourceFilePath, relatedThoughtsLimit = 6, relatedThoughtsMinChars = 24,
    onRelatedThoughtOpenPath, onRelatedThoughtOpenPathInNewTab,
  } = settings
  const stewardFilePath = (aiStewardFilePath ?? currentPath).trim()
  return (
    <EditorAiPanelBlock
      text={text}
      onTextChange={onTextChange}
      assist={assist}
      review={review}
      disabled={aiAssistDisabled}
      helperText={aiAssistHelperText}
      steward={aiStewardEnabled ? { filePath: stewardFilePath, onApplySuggestion: onAiStewardApplySuggestion } : null}
      related={relatedThoughtsEnabled ? {
        sourceFilePath: (relatedThoughtsSourceFilePath ?? stewardFilePath).trim() || undefined,
        limit: relatedThoughtsLimit,
        minChars: relatedThoughtsMinChars,
        onOpenPath: onRelatedThoughtOpenPath,
        onOpenPathInNewTab: onRelatedThoughtOpenPathInNewTab,
      } : null}
    />
  )
}

const MarkdownRichEditorBlockInner = forwardRef<MarkdownRichEditorBlockHandle, MarkdownRichEditorBlockProps>(function MarkdownRichEditorBlock(props, ref) {
  const {
    value: fileText,
    onChange: onFileTextChange,
    valueTurn,
    findQuery,
    onFindMatches,
    onFindRequest,
    onSaveRequest,
    currentPath = '',
    languagePath,
    className,
    editorClassName,
    placeholder = 'Write markdown…',
    compactMobile = false,
    initialCursorHint = null,
    onOpenWikilink,
    enableAiAssist = true,
    aiPanelOpen: controlledAiPanelOpen,
    defaultAiPanelOpen = false,
    onAiPanelOpenChange,
    aiAssistScope = 'markdown_editor',
    aiAssistUseCase = 'markdown.assist',
    aiStewardEnabled = true,
    typographyProfile = 'default',
    focusKeyboardInsetPx = 0,
    onReady,
  } = props
  const { resolvedColorMode } = useUIThemeBlock()
  const editorCanvasClassName = resolvedColorMode === 'dark' ? 'bg-background' : 'bg-white'
  const editorViewRef = useRef<EditorView | null>(null)
  const look = useEditorLook(languagePath ?? currentPath, typographyProfile)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; hasSelection: boolean } | null>(null)
  const [currentCursorLine, setCurrentCursorLine] = useState(1)
  const [aiPanelOpen, setAiPanelOpen] = useAiPanelOpen(controlledAiPanelOpen, defaultAiPanelOpen, onAiPanelOpenChange)
  const editorRootRef = useRef<HTMLDivElement | null>(null)
  const [mindmapPanelOpen, setMindmapPanelOpen] = useState(false)
  const [inlineDiffSession, setInlineDiffSession] = useState<InlineTextDiffSessionBlock | null>(null)
  const assist = useAiAssistRuntimeBlock({
    scope: aiAssistScope,
    useCase: aiAssistUseCase,
    syncedModelScopes: aiStewardEnabled ? ['steward_metadata'] : undefined,
    syncedProviderScopes: aiStewardEnabled ? ['steward_metadata'] : undefined,
  })

  const { value, codeMirrorValue, onChange, takeTyped, onEditorMade } = useEditorTextBlock({
    fileText, valueTurn, onFileTextChange, editorViewRef,
    followsTyping: aiPanelOpen || mindmapPanelOpen || inlineDiffSession !== null,
  })
  const review = useInlineDiffReviewBlock({
    session: inlineDiffSession, setSession: setInlineDiffSession, value, onChange, editorViewRef,
  })
  const normalizedPath = currentPath.trim()
  const supportsMindmap = normalizedPath.length > 0
    && /\.md$/i.test(normalizedPath)
    && !/\.excalidraw\.md$/i.test(normalizedPath)

  const actions = useEditorActionsBlock(editorViewRef)
  useEditorHandle(ref, editorViewRef, actions)

  const slash = useEditorSlashMenuBlock({ enabled: look.isMarkdown, editorViewRef, editorRootRef, applyPatch: actions.applyPatch })
  const wikilink = useWikilinkPickerBlock({ enabled: look.isMarkdown, currentPath, editorViewRef })

  const find = useEditorFindBlock({ findQuery, onFindMatches, onFindRequest, editorViewRef })

  const { extensions, basicSetup } = useRichEditorExtensionsBlock({
    look, compactMobile, placeholder, currentPath, onSaveRequest, onOpenWikilink, review, slash, wikilink, find,
    onContextMenu: setContextMenu, onCursorLine: setCurrentCursorLine,
  })

  const { clearAssistState } = assist
  const hasAssistResult = Boolean(assist.assistSuggestion || assist.assistError)
  const handleEditorChange = useCallback((next: string, update: { startState: EditorState }) => {
    takeTyped(next, () => update.startState.doc.toString())
    if (hasAssistResult) clearAssistState()
  }, [clearAssistState, hasAssistResult, takeTyped])

  usePasteAsTableBlock(editorViewRef)

  const panels = {
    ai: enableAiAssist ? { isOpen: aiPanelOpen, toggle: () => setAiPanelOpen(!aiPanelOpen) } : null,
    mindmap: supportsMindmap ? { isOpen: mindmapPanelOpen, toggle: () => setMindmapPanelOpen(prev => !prev) } : null,
  }
  return (
    <div
      ref={editorRootRef}
      className={cn('ltm-markdown-rich-editor relative flex min-h-0 flex-col', editorCanvasClassName, className)}
      style={look.focusProfile
        ? { [FOCUS_KEYBOARD_INSET_VAR_BLOCK]: `${Math.max(0, Math.round(focusKeyboardInsetPx))}px` } as CSSProperties
        : undefined}
    >
      <EditorBars settings={props} panels={panels} text={value} currentLine={currentCursorLine} actions={actions} />

      <MarkdownMindmapPanelBlock
        inputPath={normalizedPath}
        content={value}
        open={supportsMindmap && mindmapPanelOpen}
      />

      {enableAiAssist && aiPanelOpen && <Suspense fallback={null}><EditorAiPart settings={props} text={value} onTextChange={onChange} assist={assist} review={review} /></Suspense>}

      <div className={cn('ltm-markdown-rich-editor-surface flex min-h-0 flex-1 flex-col overflow-hidden', editorCanvasClassName, editorClassName)}>
        <CodeMirror
          value={codeMirrorValue}
          height="100%"
          theme={resolvedColorMode === 'dark' ? 'dark' : 'light'}
          className={cn('h-full', editorCanvasClassName)}
          basicSetup={basicSetup}
          extensions={extensions}
          onCreateEditor={(view) => {
            editorViewRef.current = view
            onEditorMade(view)
            // Edit pressed with the keyboard: the button is gone, and typing goes to the note
            if (document.activeElement === document.body && document.documentElement.hasAttribute('data-keyboard-nav')) view.focus()
            if (initialCursorHint) putCaretAt(view, initialCursorHint)
            setCurrentCursorLine(view.state.doc.lineAt(view.state.selection.main.head).number)
            onReady?.()
          }}
          onChange={handleEditorChange}
        />
      </div>

      {contextMenu && (
        <EditorContextMenuBlock {...contextMenu} editorViewRef={editorViewRef} applyPatch={actions.applyPatch} onClose={() => setContextMenu(null)} />
      )}

      {slash.menu && <EditorSlashCommandMenuBlock {...slash.menu} />}

      <EditorWikilinkPickerBlock {...wikilink.picker} />
    </div>
  )
})

// Memo so tab-switch re-renders of the host page don't re-run the editor
// when its props haven't actually changed. Combined with stable callback
// props at the call site, this avoids CodeMirror's measure→paint→remeasure
// cycle (~600ms) from firing on every parent render.
const MarkdownRichEditorBlock = memo(MarkdownRichEditorBlockInner)
export default MarkdownRichEditorBlock
