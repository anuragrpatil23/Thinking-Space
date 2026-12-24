// The one editor for notes and text files: CodeMirror, and what is around it. This
// file sets it up and puts the parts together; each part has a file of its own:
//   its text, between the page and CodeMirror   useEditorTextBlock
//   how it looks                                richEditorThemeBlock
//   the `/` menu, the `[[` list                 useEditorSlashMenuBlock, useWikilinkPickerBlock
//   an AI suggestion reviewed in the text       useInlineDiffReviewBlock, inlineDiffWidgetBlock
//   the AI panel, the bars, the right-click menu  Editor…Block.tsx
// The rules: docs/contracts/EDITOR.md.

import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { redo, undo } from '@codemirror/commands'
import { EditorState, Prec, type Extension } from '@codemirror/state'
import { EditorView, keymap, placeholder as cmPlaceholder } from '@codemirror/view'
import CodeMirror from '@uiw/react-codemirror'

import { useAiAssistRuntimeBlock } from '@/components/lego_blocks/hooks/integrations/useAiAssistRuntimeBlock'
import { useEditorSlashMenuBlock } from '@/components/lego_blocks/hooks/shared/useEditorSlashMenuBlock'
import { useEditorTextBlock } from '@/components/lego_blocks/hooks/shared/useEditorTextBlock'
import { useInlineDiffReviewBlock } from '@/components/lego_blocks/hooks/shared/useInlineDiffReviewBlock'
import { usePasteAsTableBlock } from '@/components/lego_blocks/hooks/shared/usePasteAsTableBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useWikilinkPickerBlock } from '@/components/lego_blocks/hooks/shared/useWikilinkPickerBlock'
import EditorAiPanelBlock from '@/components/lego_blocks/integrations/EditorAiPanelBlock'
import EditorContextMenuBlock from '@/components/lego_blocks/integrations/EditorContextMenuBlock'
import EditorFormattingBarBlock from '@/components/lego_blocks/integrations/EditorFormattingBarBlock'
import EditorHeaderControlsBlock from '@/components/lego_blocks/integrations/EditorHeaderControlsBlock'
import EditorWikilinkPickerBlock from '@/components/lego_blocks/integrations/EditorWikilinkPickerBlock'
import MarkdownMindmapPanelBlock from '@/components/lego_blocks/integrations/MarkdownMindmapPanelBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { editorBasicSetupBlock } from '@/components/lego_blocks/units/editorBasicSetupBlock'
import { isIphoneEditorRuntimeBlock } from '@/components/lego_blocks/units/editorCaretThemeBlock'
import type { EditorPatchFactoryBlock } from '@/components/lego_blocks/units/editorCommandsBlock'
import { placeOfCursorHintBlock, type EditorCursorHintBlock } from '@/components/lego_blocks/units/editorCursorHintBlock'
import { resolveEditorLanguageBlock } from '@/components/lego_blocks/units/editorLanguageBlock'
import { pastedPictureBlock } from '@/components/lego_blocks/units/editorOpenQueryBlock'
import EditorSlashCommandMenuBlock from '@/components/lego_blocks/units/EditorSlashCommandMenuBlock'
import {
  applyFindQueryBlock,
  createFindMatchLayerBlock,
  findMatchField,
  focusFindMatchBlock,
  stepFindMatchBlock,
} from '@/components/lego_blocks/units/findMatchLayerBlock'
import {
  createFocusTypographyThemeBlock,
  FOCUS_KEYBOARD_INSET_VAR_BLOCK,
  type EditorTypographyProfileBlock,
} from '@/components/lego_blocks/units/iaTypographyProfileBlock'
import { keepPlaceOnNewValueBlock } from '@/components/lego_blocks/units/keepPlaceOnNewValueBlock'
import { findEditorLinkAtColumnBlock } from '@/components/lego_blocks/units/markdownEditorLinkClickBlock'
import { createMarkdownInlineImageExtensionBlock } from '@/components/lego_blocks/units/markdownInlineImageExtensionBlock'
import { createMarkdownSyntaxHidingExtensionBlock } from '@/components/lego_blocks/units/markdownSyntaxHidingExtensionBlock'
import { createMarkdownTaskCheckboxExtensionBlock } from '@/components/lego_blocks/units/markdownTaskCheckboxExtensionBlock'
import { pastePictureBlock } from '@/components/lego_blocks/units/pastePictureBlock'
import { richEditorThemeBlock } from '@/components/lego_blocks/units/richEditorThemeBlock'
import { createSelectionMatchLayerBlock } from '@/components/lego_blocks/units/selectionMatchLayerBlock'
import { smallestChangeBlock } from '@/components/lego_blocks/units/smallestChangeBlock'
import { cn } from '@/lib/utils'
import type { AiSettingsScope } from '@/services/lego_blocks/integrations/aiSettingsBlock'
import { readMarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import type { InlineTextDiffSessionBlock } from '@/services/lego_blocks/units/inlineTextDiffBlock'
import type { NoteFindQuery } from '@/services/lego_blocks/units/searchHighlightTermsBlock'
import type { StewardMetadataSuggestion } from '@/services/orchestrators/stewardMetadataOrch'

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

const MarkdownRichEditorBlockInner = forwardRef<MarkdownRichEditorBlockHandle, MarkdownRichEditorBlockProps>(function MarkdownRichEditorBlock({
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
  toolbarClassName,
  placeholder = 'Write markdown…',
  compactMobile = false,
  toolbarAlwaysVisible = false,
  headerControlsContainer = null,
  headerControlsLayout = 'bar',
  headerMindmap = true,
  initialCursorHint = null,
  onOpenWikilink,
  enableFormattingToolbar = true,
  enableAiAssist = true,
  aiPanelOpen: controlledAiPanelOpen,
  defaultAiPanelOpen = false,
  onAiPanelOpenChange,
  aiAssistScope = 'markdown_editor',
  aiAssistUseCase = 'markdown.assist',
  aiAssistHelperText,
  aiAssistDisabled = false,
  aiStewardEnabled = true,
  aiStewardFilePath,
  onAiStewardApplySuggestion,
  relatedThoughtsEnabled = true,
  relatedThoughtsSourceFilePath,
  relatedThoughtsLimit = 6,
  relatedThoughtsMinChars = 24,
  onRelatedThoughtOpenPath,
  onRelatedThoughtOpenPathInNewTab,
  typographyProfile = 'default',
  focusKeyboardInsetPx = 0,
  onReady,
}, ref) {
  const { layout } = useUILayoutBlock()
  const { resolvedColorMode } = useUIThemeBlock()
  const editorCanvasClassName = resolvedColorMode === 'dark' ? 'bg-background' : 'bg-white'
  const isIphoneRuntime = useMemo(
    () => isIphoneEditorRuntimeBlock(layout),
    [layout.mode, layout.surface],
  )
  const editorViewRef = useRef<EditorView | null>(null)
  const findEnabled = findQuery !== undefined
  const onFindMatchesRef = useRef(onFindMatches)
  onFindMatchesRef.current = onFindMatches
  const onFindRequestRef = useRef(onFindRequest)
  onFindRequestRef.current = onFindRequest
  const currentPathRef = useRef(currentPath)
  useEffect(() => { currentPathRef.current = currentPath }, [currentPath])
  // Read through a ref so the keymap extension never has to be rebuilt (which
  // would tear down and remount the editor state) when the handler identity
  // changes.
  const onSaveRequestRef = useRef(onSaveRequest)
  useEffect(() => { onSaveRequestRef.current = onSaveRequest }, [onSaveRequest])
  // One editor engine, per-file-type grammar: markdown files get the markdown
  // grammar + live-preview decorations, code files get real highlighting.
  const editorLanguage = useMemo(() => resolveEditorLanguageBlock(languagePath ?? currentPath), [languagePath, currentPath])
  // Live-preview markdown should LOOK like the document, not a code editor:
  // prose font + view-mode spacing, no gutters. Code files keep the editor feel.
  // Focus typography applies to markdown only — a code file in the New Note
  // tab should still look like code.
  const focusProfile = typographyProfile === 'focus' && editorLanguage.kind === 'markdown'
  const proseEditing = editorLanguage.kind === 'markdown'
    && readMarkdownEditorSettingsBlock().livePreviewSyntaxHiding
  const onOpenWikilinkRef = useRef(onOpenWikilink)
  useEffect(() => { onOpenWikilinkRef.current = onOpenWikilink }, [onOpenWikilink])
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; hasSelection: boolean } | null>(null)
  const [toolbarOpen, setToolbarOpen] = useState(false)
  const [currentCursorLine, setCurrentCursorLine] = useState(1)
  const [internalAiPanelOpen, setInternalAiPanelOpen] = useState(defaultAiPanelOpen)
  const editorRootRef = useRef<HTMLDivElement | null>(null)
  const [mindmapPanelOpen, setMindmapPanelOpen] = useState(false)
  const [inlineDiffSession, setInlineDiffSession] = useState<InlineTextDiffSessionBlock | null>(null)
  const assist = useAiAssistRuntimeBlock({
    scope: aiAssistScope,
    useCase: aiAssistUseCase,
    syncedModelScopes: aiStewardEnabled ? ['steward_metadata'] : undefined,
    syncedProviderScopes: aiStewardEnabled ? ['steward_metadata'] : undefined,
  })

  const aiPanelOpen = controlledAiPanelOpen ?? internalAiPanelOpen
  const { value, codeMirrorValue, onChange, takeTyped, onEditorMade } = useEditorTextBlock({
    fileText, valueTurn, onFileTextChange, editorViewRef,
    followsTyping: aiPanelOpen || mindmapPanelOpen || inlineDiffSession !== null,
  })
  const review = useInlineDiffReviewBlock({
    session: inlineDiffSession, setSession: setInlineDiffSession, value, onChange, editorViewRef,
  })
  const { render: inlineDiffRender, decorations: inlineDiffDecorations } = review
  const showToolbar = enableFormattingToolbar && (toolbarAlwaysVisible || toolbarOpen)
  const stewardFilePath = (aiStewardFilePath ?? currentPath ?? '').trim()
  const normalizedPath = currentPath.trim()
  const supportsMindmap = normalizedPath.length > 0
    && /\.md$/i.test(normalizedPath)
    && !/\.excalidraw\.md$/i.test(normalizedPath)

  const setAiPanelOpen = useCallback((open: boolean) => {
    if (controlledAiPanelOpen === undefined) {
      setInternalAiPanelOpen(open)
    }
    onAiPanelOpenChange?.(open)
  }, [controlledAiPanelOpen, onAiPanelOpenChange])

  const undoEditor = () => {
    const view = editorViewRef.current
    if (!view) return
    undo(view)
    view.focus()
  }

  const redoEditor = () => {
    const view = editorViewRef.current
    if (!view) return
    redo(view)
    view.focus()
  }

  useImperativeHandle(ref, () => ({
    stepFind: (direction: 1 | -1) => {
      const view = editorViewRef.current
      if (view) stepFindMatchBlock(view, direction)
    },
    undo: undoEditor,
    redo: redoEditor,
    focus: (atEnd) => {
      const view = editorViewRef.current
      if (atEnd && view?.state.selection.main.head === 0) view.dispatch({ selection: { anchor: view.state.doc.length }, scrollIntoView: true })
      view?.focus()
    },
  }))

  const applyPatch = useCallback((patchFactory: EditorPatchFactoryBlock) => {
    const view = editorViewRef.current
    if (!view) return
    const state = view.state
    const { from, to } = state.selection.main
    const source = state.doc.toString()
    const patch = patchFactory(source, from, to)
    view.dispatch({
      // Only what differs: replacing the whole text would scroll the note and close its folds
      changes: smallestChangeBlock(source, patch.value),
      selection: {
        anchor: patch.start,
        head: patch.end,
      },
    })
    view.focus()
  }, [])

  const isMarkdown = editorLanguage.kind === 'markdown'
  const slash = useEditorSlashMenuBlock({ enabled: isMarkdown, editorViewRef, editorRootRef, applyPatch })
  const wikilink = useWikilinkPickerBlock({ enabled: isMarkdown, currentPath, editorViewRef })

  const extensions = useMemo(() => {
    const uiTheme = richEditorThemeBlock({ compactMobile, focusProfile, isIphoneRuntime, proseEditing })
    // After uiTheme, so the profile's measure, font and padding win and the rest stays.
    const focusTheme = focusProfile ? [createFocusTypographyThemeBlock({ compact: compactMobile })] : []

    const nextExtensions: Extension[] = [
      editorLanguage.extension,
      EditorView.lineWrapping,
      keepPlaceOnNewValueBlock,
      cmPlaceholder(placeholder),
      uiTheme,
      // Same highlight as `highlightSelectionMatches`, painted underneath the
      // text instead of wrapped around it — see the block for why the built-in
      // made the line reflow. `basicSetup` turns the built-in off below.
      createSelectionMatchLayerBlock(),
      ...(inlineDiffRender ? [EditorState.readOnly.of(true)] : []),
      ...(inlineDiffDecorations ? [EditorView.decorations.of(inlineDiffDecorations)] : []),
      EditorView.updateListener.of((update) => {
        const nextLine = update.state.doc.lineAt(update.state.selection.main.head).number
        setCurrentCursorLine((prev) => (prev === nextLine ? prev : nextLine))
      }),
      slash.listener,
      wikilink.listener,
      EditorView.domEventHandlers({
        mousedown(event, view) {
          // ⌘/Ctrl-click follows links (view-mode parity); plain click keeps
          // placing the cursor. Claiming the event also suppresses CM's
          // add-multicursor default for that click.
          if (!(event.metaKey || event.ctrlKey)) return false
          const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
          if (pos == null) return false
          const line = view.state.doc.lineAt(pos)
          const hit = findEditorLinkAtColumnBlock(line.text, pos - line.from)
          if (!hit) return false
          event.preventDefault()
          if (hit.kind === 'external') {
            if (window.electronAPI?.openExternal) void window.electronAPI.openExternal(hit.target)
            else window.open(hit.target, '_blank', 'noopener')
          } else {
            onOpenWikilinkRef.current?.(hit.target, event.shiftKey)
          }
          return true
        },
        paste(event, view) {
          const picture = pastedPictureBlock(event.clipboardData)
          if (!picture) return false
          event.preventDefault()
          void pastePictureBlock(picture, view, currentPathRef.current)
          return true
        },
        contextmenu(event, view) {
          event.preventDefault()
          setContextMenu({
            x: event.clientX,
            y: event.clientY,
            hasSelection: !view.state.selection.main.empty,
          })
          return true
        },
      }),
      slash.keys,
      Prec.highest(keymap.of([
        {
          // `Mod-` is Cmd on macOS and Ctrl elsewhere. Returning true consumes
          // the event, which is what stops Electron opening its own save
          // dialog over the top of the note.
          key: 'Mod-s',
          run: () => {
            const handler = onSaveRequestRef.current
            if (!handler) return false
            handler()
            return true
          },
        },
      ])),
      EditorView.contentAttributes.of({ 'aria-label': 'Note text' }),
      // Live-preview decorations — markdown files only; code files get their
      // grammar without markdown rendering on top. Flags are read per
      // decoration pass, so the Settings toggle applies without a remount.
      ...(isMarkdown
        ? [
            createMarkdownInlineImageExtensionBlock({
              getCurrentPath: () => currentPathRef.current ?? null,
            }),
            createMarkdownSyntaxHidingExtensionBlock({
              // The focus profile always decorates: its whole point is dimmed
              // markers, which the global live-preview toggle must not switch off.
              isEnabled: () => focusProfile || readMarkdownEditorSettingsBlock().livePreviewSyntaxHiding,
              markerMode: () => (focusProfile ? 'dim' : 'hide'),
            }),
            createMarkdownTaskCheckboxExtensionBlock({
              isEnabled: () => readMarkdownEditorSettingsBlock().livePreviewSyntaxHiding,
            }),
          ]
        : []),
      ...focusTheme,
      ...(findEnabled ? [
        createFindMatchLayerBlock(),
        EditorView.updateListener.of((update) => {
          const before = update.startState.field(findMatchField, false)
          const after = update.state.field(findMatchField, false)
          if (!after || before === after) return
          onFindMatchesRef.current?.({ count: after.matches.length, current: after.current })
          // The note's text arrived after the query did: bring the first match in.
          if (before && before.matches.length === 0 && after.matches.length > 0) {
            requestAnimationFrame(() => focusFindMatchBlock(update.view, 0))
          }
        }),
        // Above CodeMirror's own search keymap: ⌘F opens the note's find bar.
        Prec.high(keymap.of([
          { key: 'Mod-f', run: () => { onFindRequestRef.current?.(); return Boolean(onFindRequestRef.current) } },
          { key: 'Mod-g', run: (view) => stepFindMatchBlock(view, 1) },
          { key: 'Shift-Mod-g', run: (view) => stepFindMatchBlock(view, -1) },
        ])),
      ] : []),
    ]
    return nextExtensions
    // `focusKeyboardInsetPx` is deliberately NOT a dependency: every identity
    // change here costs a full `StateEffect.reconfigure` (react-codemirror
    // reconfigures whenever the extension array changes), which recompiles
    // every theme in the set and mounts another `<style>` element. The
    // keyboard inset moves several times per keyboard animation, so wiring it
    // in here stalled the first tap and leaked stylesheets for the rest of the
    // session. It rides `FOCUS_KEYBOARD_INSET_VAR_BLOCK` on the root instead.
  }, [compactMobile, editorLanguage, isIphoneRuntime, proseEditing, focusProfile, inlineDiffDecorations, inlineDiffRender, placeholder, findEnabled, isMarkdown, slash.keys, slash.listener, wikilink.listener])

  // Light up the note's find query. The view may mount a frame after this
  // effect; applying is idempotent, so try again then.
  useEffect(() => {
    if (!findEnabled) return undefined
    const apply = () => {
      const view = editorViewRef.current
      if (view) applyFindQueryBlock(view, findQuery ?? null)
    }
    apply()
    const frame = requestAnimationFrame(apply)
    return () => cancelAnimationFrame(frame)
  }, [findEnabled, findQuery])

  const jumpToHeadingLine = useCallback((lineNumber: number) => {
    const view = editorViewRef.current
    if (!view) return
    const boundedLine = Math.max(1, Math.min(lineNumber, view.state.doc.lines))
    const line = view.state.doc.line(boundedLine)
    view.dispatch({
      selection: {
        anchor: line.from,
        head: line.from,
      },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    })
    view.focus()
  }, [])

  const { clearAssistState } = assist
  const hasAssistResult = Boolean(assist.assistSuggestion || assist.assistError)
  const handleEditorChange = useCallback((next: string, update: { startState: EditorState }) => {
    takeTyped(next, () => update.startState.doc.toString())
    if (hasAssistResult) clearAssistState()
  }, [clearAssistState, hasAssistResult, takeTyped])

  usePasteAsTableBlock(editorViewRef)

  const basicSetup = useMemo(() => editorBasicSetupBlock({ isIphoneRuntime, proseEditing }), [isIphoneRuntime, proseEditing])

  const panels = {
    ai: enableAiAssist ? { isOpen: aiPanelOpen, toggle: () => setAiPanelOpen(!aiPanelOpen) } : null,
    mindmap: supportsMindmap ? { isOpen: mindmapPanelOpen, toggle: () => setMindmapPanelOpen(prev => !prev) } : null,
  }
  const headerControlsBlock = (enableFormattingToolbar && !toolbarAlwaysVisible) ? (
    <EditorHeaderControlsBlock
      ai={showToolbar ? null : panels.ai}
      mindmap={showToolbar || !headerMindmap ? null : panels.mindmap}
      formatting={{ isOpen: toolbarOpen, toggle: () => setToolbarOpen(prev => !prev) }}
      layout={headerControlsLayout}
      inHostBar={headerControlsContainer !== null}
    />
  ) : null

  return (
    <div
      ref={editorRootRef}
      className={cn('ltm-markdown-rich-editor relative flex min-h-0 flex-col', editorCanvasClassName, className)}
      style={focusProfile
        ? { [FOCUS_KEYBOARD_INSET_VAR_BLOCK]: `${Math.max(0, Math.round(focusKeyboardInsetPx))}px` } as CSSProperties
        : undefined}
    >
      {headerControlsBlock && (
        headerControlsContainer
          ? createPortal(headerControlsBlock, headerControlsContainer)
          : headerControlsBlock
      )}

      {showToolbar && (
        <EditorFormattingBarBlock
          text={value}
          currentLine={currentCursorLine}
          compactMobile={compactMobile}
          className={toolbarClassName}
          applyPatch={applyPatch}
          onSelectHeading={jumpToHeadingLine}
          onUndo={undoEditor}
          onRedo={redoEditor}
          {...panels}
        />
      )}

      <MarkdownMindmapPanelBlock
        inputPath={normalizedPath}
        content={value}
        open={supportsMindmap && mindmapPanelOpen}
      />

      {enableAiAssist && aiPanelOpen && (
        <EditorAiPanelBlock
          text={value}
          onTextChange={onChange}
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
      )}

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
            const anchor = initialCursorHint ? placeOfCursorHintBlock(view.state.doc.toString(), initialCursorHint) : null
            if (anchor !== null) {
              view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: 'center' }) })
              view.focus()
            }
            setCurrentCursorLine(view.state.doc.lineAt(view.state.selection.main.head).number)
            onReady?.()
          }}
          onChange={handleEditorChange}
        />
      </div>

      {contextMenu && (
        <EditorContextMenuBlock {...contextMenu} editorViewRef={editorViewRef} applyPatch={applyPatch} onClose={() => setContextMenu(null)} />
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
