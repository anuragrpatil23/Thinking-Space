import { type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { MarkdownDocumentConflictError } from '@/services/orchestrators/markdownDocumentsOrch'
import { type ExcalidrawSaveTriggerBlock } from '@/services/lego_blocks/units/excalidrawSaveGuardBlock'
import { type EditorTypographyProfileBlock } from '@/components/lego_blocks/units/iaTypographyProfileBlock'
import { resolveWikilinkAssetTargetOrch, resolveWikilinkTargetOrch } from '@/services/orchestrators/obsidianLinkOrch'
import { openFileInNewTabOrch } from '@/services/orchestrators/fileSystemOrch'
import MarkdownRichEditorBlock, { type MarkdownRichEditorBlockHandle } from '@/components/lego_blocks/integrations/MarkdownRichEditorLazyBlock'
import { cn } from '@/lib/utils'
import { type StewardMetadataSuggestion } from '@/services/orchestrators/stewardMetadataOrch'
import { type NoteFindQuery } from '@/services/lego_blocks/units/searchHighlightTermsBlock'
import { type UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'

/** A markdown document while it is being edited: the editor and its frontmatter. Moved out of MarkdownDocumentBlock.tsx unchanged (2026-12-18). */
export default function MarkdownDocumentEditPaneBlock({
  autoSaving,
  bodyEditorRef,
  conflict,
  displayDraft,
  draftFrontmatter,
  findCapable,
  findQuery,
  handleApplyStewardSuggestion,
  handleSave,
  isExcalidrawDoc,
  isIosPhone,
  layout,
  loading,
  normalizePathForCompare,
  openFind,
  openLinkedPath,
  openRelatedThoughtPath,
  path,
  pendingEditCaretHintRef,
  reportEditFindMatches,
  saveError,
  saving,
  setDraft,
  setSaveConfirmToken,
  setShowAiPanel,
  showAiPanel,
  typographyProfile,
  useLatestConflictVersion,
}: {
  autoSaving: boolean
  bodyEditorRef: MutableRefObject<MarkdownRichEditorBlockHandle | null>
  conflict: MarkdownDocumentConflictError | null
  displayDraft: string
  draftFrontmatter: string
  findCapable: boolean
  findQuery: NoteFindQuery | null
  handleApplyStewardSuggestion: (suggestion: StewardMetadataSuggestion) => Promise<void>
  handleSave: (trigger?: ExcalidrawSaveTriggerBlock) => Promise<void>
  isExcalidrawDoc: boolean
  isIosPhone: boolean
  layout: UILayoutState
  loading: boolean
  normalizePathForCompare: (candidate: string) => string
  openFind: () => void
  openLinkedPath: ((path: string) => void) | undefined
  openRelatedThoughtPath: ((path: string) => void) | undefined
  path: string
  pendingEditCaretHintRef: MutableRefObject<{ before: string; after: string; } | null>
  reportEditFindMatches: (next: { count: number; current: number; }) => void
  saveError: string | null
  saving: boolean
  setDraft: Dispatch<SetStateAction<string>>
  setSaveConfirmToken: Dispatch<SetStateAction<number>>
  setShowAiPanel: Dispatch<SetStateAction<boolean>>
  showAiPanel: boolean
  typographyProfile: EditorTypographyProfileBlock | undefined
  useLatestConflictVersion: () => void
}) {
  return (
    <>
    <div className={cn('space-y-4', isIosPhone && 'px-3 pb-[calc(var(--ltm-safe-bottom,0px)+0.4rem)]')}>
      <div data-ltm-edge-swipe-ignore="true">
        <MarkdownRichEditorBlock
          ref={bodyEditorRef}
          onSaveRequest={() => { void handleSave().then(() => setSaveConfirmToken(Date.now())) }}
          findQuery={findCapable ? findQuery : undefined}
          onFindMatches={reportEditFindMatches}
          onFindRequest={openFind}
          initialCursorHint={pendingEditCaretHintRef.current}
          onOpenWikilink={(target, openInNewTab) => {
            void (async () => {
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
          }}
          value={displayDraft}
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
          onRelatedThoughtOpenPath={(relatedPath) => {
            if (!openRelatedThoughtPath) return
            if (normalizePathForCompare(relatedPath) === normalizePathForCompare(path)) return
            openRelatedThoughtPath(relatedPath)
          }}
          onRelatedThoughtOpenPathInNewTab={(relatedPath) => {
            if (normalizePathForCompare(relatedPath) === normalizePathForCompare(path)) return
            openFileInNewTabOrch(relatedPath)
          }}
          onChange={(next) => {
            setDraft(`${draftFrontmatter}${next}`)
          }}
          className={cn(
            'min-h-[44vh] sm:min-h-[52vh] lg:min-h-[62vh]',
            isIosPhone && 'min-h-0 h-full',
          )}
        />
      </div>

      {autoSaving && !saving && (
        <div className="text-xs text-muted-foreground">Auto-saving…</div>
      )}

      {saveError && (
        <div className="rounded-lg border border-destructive-vivid/30 bg-destructive-vivid/10 px-3 py-2 text-sm text-destructive-strong">
          {saveError}
        </div>
      )}

      {conflict && (
        <Button
          onClick={useLatestConflictVersion}
          type="button"
          variant="outline"
        >
          Load latest file version
        </Button>
      )}
    </div>
    </>
  )
}
