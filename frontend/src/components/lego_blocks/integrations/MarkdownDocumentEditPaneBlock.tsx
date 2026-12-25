import { useMemo, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { MarkdownDocumentConflictError } from '@/services/orchestrators/markdownDocumentsOrch'
import { type ExcalidrawSaveTriggerBlock } from '@/services/lego_blocks/units/excalidrawSaveGuardBlock'
import { type EditorTypographyProfileBlock } from '@/components/lego_blocks/units/iaTypographyProfileBlock'
import { resolveWikilinkAssetTargetOrch, resolveWikilinkTargetOrch } from '@/services/orchestrators/obsidianLinkOrch'
import { openFileInNewTabOrch } from '@/services/orchestrators/fileSystemOrch'
import MarkdownRichEditorBlock, { type MarkdownRichEditorBlockHandle } from '@/components/lego_blocks/integrations/MarkdownRichEditorLazyBlock'
import { DocumentProblemBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import type { EditorCursorHintBlock } from '@/components/lego_blocks/units/editorCursorHintBlock'
import { cn } from '@/lib/utils'
import { type StewardMetadataSuggestion } from '@/services/orchestrators/stewardMetadataOrch'
import { type NoteFindQuery } from '@/services/lego_blocks/units/searchHighlightTermsBlock'
import { type UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'

const normalizePathForCompare = (candidate: string): string => (
  candidate
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.?\//, '')
    .toLowerCase()
)

/** A markdown document while it is being edited: the editor and its frontmatter. Moved out of MarkdownDocumentBlock.tsx unchanged (2026-12-18). */
export default function MarkdownDocumentEditPaneBlock({
  bodyEditorRef,
  conflict,
  displayDraft,
  draftFrontmatter,
  draftTurn,
  findCapable,
  findQuery,
  handleApplyStewardSuggestion,
  handleSave,
  isExcalidrawDoc,
  isIosPhone,
  layout,
  loading,
  openFind,
  openLinkedPath,
  openRelatedThoughtPath,
  path,
  pendingEditCaretHintRef,
  reportEditFindMatches,
  saveError,
  setDraft,
  setSaveConfirmToken,
  setShowAiPanel,
  showAiPanel,
  typeDraft,
  typographyProfile,
  useLatestConflictVersion,
}: {
  bodyEditorRef: MutableRefObject<MarkdownRichEditorBlockHandle | null>
  conflict: MarkdownDocumentConflictError | null
  displayDraft: string
  draftFrontmatter: string
  /** Goes up when something other than typing changed the text. */
  draftTurn: number
  findCapable: boolean
  findQuery: NoteFindQuery | null
  handleApplyStewardSuggestion: (suggestion: StewardMetadataSuggestion) => Promise<void>
  handleSave: (trigger?: ExcalidrawSaveTriggerBlock) => Promise<void>
  isExcalidrawDoc: boolean
  isIosPhone: boolean
  layout: UILayoutState
  loading: boolean
  openFind: () => void
  openLinkedPath: ((path: string) => void) | undefined
  openRelatedThoughtPath: ((path: string) => void) | undefined
  path: string
  pendingEditCaretHintRef: MutableRefObject<EditorCursorHintBlock | null>
  reportEditFindMatches: (next: { count: number; current: number; }) => void
  saveError: string | null
  setDraft: Dispatch<SetStateAction<string>>
  setSaveConfirmToken: Dispatch<SetStateAction<number>>
  setShowAiPanel: Dispatch<SetStateAction<boolean>>
  showAiPanel: boolean
  /** The text as typed: kept and saved, and the page is not drawn for it. */
  typeDraft: (next: string, before?: () => string) => void
  typographyProfile: EditorTypographyProfileBlock | undefined
  useLatestConflictVersion: () => void
}) {
  // One set of calls for as long as the pane is open, so that the editor is not drawn again when a
  // save begins or ends. What they need is read when they are called.
  const now = useRef({ path, draftFrontmatter, handleSave, openLinkedPath, openRelatedThoughtPath })
  now.current = { path, draftFrontmatter, handleSave, openLinkedPath, openRelatedThoughtPath }
  const calls = useMemo(() => {
    const isThisNote = (other: string) => normalizePathForCompare(other) === normalizePathForCompare(now.current.path)
    return {
      saveNow: () => { void now.current.handleSave().then(() => setSaveConfirmToken(Date.now())) },
      typed: (next: string, before?: () => string) => {
        const { draftFrontmatter } = now.current
        // Properties typed at the top of a note without any move to the header: the editor's text changes.
        if (!draftFrontmatter && /^---\r?\n/.test(next)) setDraft(next)
        else typeDraft(`${draftFrontmatter}${next}`, before && (() => `${draftFrontmatter}${before()}`))
      },
      openWikilink: (target: string, openInNewTab: boolean) => {
        void (async () => {
          const { path, openLinkedPath } = now.current
          try {
            const resolved = await resolveWikilinkTargetOrch({ currentPath: path, target })
            const resolvedPath = resolved.path ?? await resolveWikilinkAssetTargetOrch({ currentPath: path, target })
            if (!resolvedPath || resolvedPath === path) return
            if (openInNewTab) {
              openFileInNewTabOrch(resolvedPath)
              return
            }
            openLinkedPath?.(resolvedPath)
          } catch {
            // Unresolvable target — ignore; the raw text stays editable.
          }
        })()
      },
      openRelated: (relatedPath: string) => {
        const { openRelatedThoughtPath } = now.current
        if (openRelatedThoughtPath && !isThisNote(relatedPath)) openRelatedThoughtPath(relatedPath)
      },
      openRelatedInNewTab: (relatedPath: string) => { if (!isThisNote(relatedPath)) openFileInNewTabOrch(relatedPath) },
    }
  }, [setDraft, setSaveConfirmToken, typeDraft])

  return (
    <>
    <div className={cn('space-y-4', isIosPhone && 'px-3 pb-[calc(var(--ltm-safe-bottom,0px)+0.4rem)]')}>
      <div data-ltm-edge-swipe-ignore="true">
        <MarkdownRichEditorBlock
          ref={bodyEditorRef}
          onSaveRequest={calls.saveNow}
          findQuery={findCapable ? findQuery : undefined}
          onFindMatches={reportEditFindMatches}
          onFindRequest={openFind}
          initialCursorHint={pendingEditCaretHintRef.current}
          onOpenWikilink={calls.openWikilink}
          value={displayDraft}
          valueTurn={draftTurn}
          currentPath={path}
          compactMobile={isIosPhone}
          typographyProfile={typographyProfile}
          focusKeyboardInsetPx={typographyProfile === 'focus' ? layout.keyboardInset : undefined}
          toolbarAlwaysVisible
          aiPanelOpen={showAiPanel}
          onAiPanelOpenChange={setShowAiPanel}
          aiAssistDisabled={loading || isExcalidrawDoc}
          aiAssistScope="markdown_editor"
          aiAssistUseCase="markdown.assist"
          aiAssistHelperText="Suggestions apply inline. Auto-save is enabled by default; use Save for immediate commit. Configure provider/model in AI Settings."
          onAiStewardApplySuggestion={handleApplyStewardSuggestion}
          onRelatedThoughtOpenPath={calls.openRelated}
          onRelatedThoughtOpenPathInNewTab={calls.openRelatedInNewTab}
          onChange={calls.typed}
          className={cn(
            'min-h-[44vh] sm:min-h-[52vh] lg:min-h-[62vh]',
            isIosPhone && 'min-h-0 h-full',
          )}
        />
      </div>

      {/* Nothing that comes and goes with a save stands here: it made the text taller for a moment, and the scroll
          bar came and went with it (`npm run look -- still`). The head says "Saving…". */}
      <DocumentProblemBlock message={saveError} onLoadLatest={conflict ? useLatestConflictVersion : undefined} />
    </div>
    </>
  )
}
