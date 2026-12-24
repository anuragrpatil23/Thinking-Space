import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Plus, Save } from 'lucide-react'

import { useNativeChromeImmersionBlock } from '@/components/lego_blocks/hooks/shared/useNativeChromeImmersionBlock'
import { useTypingOnOpenBlock } from '@/components/lego_blocks/hooks/shared/useTypingOnOpenBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import DestinationPickerSheetBlock from '@/components/lego_blocks/integrations/DestinationPickerSheetBlock'
import MarkdownRichEditorBlock, { type MarkdownRichEditorBlockHandle } from '@/components/lego_blocks/integrations/MarkdownRichEditorLazyBlock'
import { NoteMetadataButtonBlock, NoteMoodButtonBlock, NoteTagsButtonBlock } from '@/components/lego_blocks/integrations/NoteBarButtonsBlock'
import NoteDraftBannerBlock from '@/components/lego_blocks/units/NoteDraftBannerBlock'
import NoteNoticesBlock from '@/components/lego_blocks/integrations/NoteNoticesBlock'
import NotePathBlock from '@/components/lego_blocks/integrations/NotePathBlock'
import NotePhoneMenuBlock from '@/components/lego_blocks/integrations/NotePhoneMenuBlock'
import { NoteSettingsPanelBlock } from '@/components/lego_blocks/integrations/NoteSettingsPanelBlock'
import NoteSettingsSheetBlock from '@/components/lego_blocks/integrations/NoteSettingsSheetBlock'
import { NoteBarTipBlock } from '@/components/lego_blocks/units/NoteBarTipBlock'
import { SaveStatusBlock } from '@/components/lego_blocks/units/SaveStatusBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { TooltipProvider } from '@/components/lego_blocks/units/ui/tooltip'
import { useNoteComposerOrch, type NoteComposerOrch } from '@/components/orchestrators/useNoteComposerOrch'
import { cn } from '@/lib/utils'
import { openFileInNewTabOrch } from '@/services/orchestrators/fileSystemOrch'
import { deriveAdaptiveShellStateBlock } from '@/services/lego_blocks/integrations/uiNavigationBlock'
import { suggestedFoldersBlock } from '@/services/lego_blocks/units/noteDestinationsBlock'
import type { SaveStatusKindBlock } from '@/services/lego_blocks/units/saveLocationBlock'

/** To-dos are added to a list, so they are sent, not saved. */
function AddTasksButton({ composer }: { composer: NoteComposerOrch }) {
  return (
    <Button
      type="button"
      size="sm"
      onClick={composer.save}
      disabled={!composer.canSave && !composer.saving}
      busy={composer.saving}
      done={composer.saveFeedbackVisible && !composer.saving ? 'Saved' : null}
      title="Append these items to the todo note"
    >
      <Save />
      Save
    </Button>
  )
}

/** On the desktop at the far right, after the other controls; on a phone the right is full, so at the left. */
function NewNoteButton({ phone, disabled, onClick }: { phone: boolean; disabled: boolean; onClick: () => void }) {
  return (
    // The phone keeps the bare +: its bar has no room for the word.
    <NoteBarTipBlock label="New note in this folder">
      <Button
        type="button"
        variant={phone ? undefined : 'outline'}
        square={phone}
        size={phone ? 'lg' : 'sm'}
        onClick={onClick}
        disabled={disabled}
        aria-label="New note in this folder"
      >
        <Plus />
        {!phone && 'New note'}
      </Button>
    </NoteBarTipBlock>
  )
}

// The bar belongs to the paper, so it takes the paper's colour — but "paper"
// is a different token per theme. In light, `--background` is grey and
// `--card` is white, so card is right. In dark the pair inverts (bg 9%, card
// 12%), so plain `bg-card` painted a visibly lighter strip across the top of
// an otherwise near-black writing surface. Follow the surface, not the token.
//
// No bottom border either. Once the bar is the same colour as the paper the
// rule was the only thing left drawing a box around the writing area, and the
// controls read as chrome floating on the page without it.
function NoteTitleBar({
  composer, phone, settings, settingsOpen, onSettingsOpenChange, onEditorSlot, onSaveNow, saveConfirmToken, onNewNote,
}: {
  composer: NoteComposerOrch
  phone: boolean
  settings: ReactNode
  settingsOpen: boolean
  onSettingsOpenChange: (open: boolean) => void
  /** Where the editor puts its own controls. */
  onEditorSlot: (slot: HTMLDivElement | null) => void
  onSaveNow: () => void
  saveConfirmToken: number
  onNewNote: () => void
}) {
  const [showMetaPanel, setShowMetaPanel] = useState(false)
  const [tagsPopoverOpen, setTagsPopoverOpen] = useState(false)
  const titleBarRef = useRef<HTMLDivElement | null>(null)
  /** On a phone the bar's popovers centre under the bar. */
  const phoneBar = phone ? titleBarRef : null

  // Ambient save state — the shared status line, not a control. Todo mode
  // has no status: `todos.create` appends, so it submits with a button.
  const isTodoMode = composer.makeThisTodo
  const saveStatusKind: SaveStatusKindBlock = isTodoMode
    ? 'idle'
    : composer.saveState === 'dirty' ? 'pending' : composer.saveState
  const saveStateBadgeBlock = (
    <SaveStatusBlock
      status={saveStatusKind}
      savedAt={composer.lastSavedAt}
      failureReason={composer.saveError}
      onSaveNow={onSaveNow}
      compact={phone}
      reserveWhenIdle={!isTodoMode}
      confirmToken={saveConfirmToken}
    />
  )

  // 28px in a 44px bar with a cursor; on the phone the HIG's 44pt, which `lg` gives a finger. At ~28pt
  // hitting mood instead of tags was routine (2026-08-01). The room comes from the status-bar strip,
  // which the bar owns rather than sitting below.
  const barButtonSize = phone ? 'lg' : 'sm'

  // Nothing to leave behind on an empty note, so no button; its room stays, so the others keep their place.
  const emptyNote = !composer.editorBody.trim()
  const newNoteButton = isTodoMode ? null : (
    <NewNoteButton phone={phone} disabled={composer.startingNewNote || !composer.destinationPath} onClick={onNewNote} />
  )

  return (
    // One provider for the whole bar — the popovers anchored inside it (mood,
    // tags, metadata) render within this tree, so their own tooltips inherit it.
    <TooltipProvider delayDuration={200}>
    {/* Grid, not flex, for the three zones. Equal `1fr` flanks centre the
        filename exactly as the old flex spacers did, but an `fr` track is
        `minmax(auto, 1fr)` — it refuses to shrink below its content, so the
        control cluster can no longer overflow its share and spill leftward over
        the filename, which is precisely how the two ended up drawn on top of
        each other twice (2026-08-01). When the name is too long to centre, the
        left flank collapses and it slides left rather than colliding.

        On phone the bar swallows the status-bar strip (`--ltm-safe-top`) rather
        than starting below it: that strip was painting the grey shell
        background above the paper, and the page is meant to read as one sheet
        from the top edge down. Paying for it in padding also buys the height
        that makes 44pt tap targets fit. */}
    <div
      ref={titleBarRef}
      data-ltm-corner-paper="bar" // themes/page-corners.css
      className={cn(
        'absolute inset-x-0 top-0 z-40 grid grid-cols-[1fr_auto_1fr] items-center gap-1 bg-card px-2 dark:bg-background sm:gap-2',
        phone
          ? 'h-[calc(3.5rem+var(--ltm-safe-top))] pt-[var(--ltm-safe-top)]'
          : 'h-11',
      )}
    >
      <div className="flex items-center justify-self-start">
        {phone && !emptyNote && newNoteButton}
      </div>

      <NotePathBlock
        targetPath={composer.targetPath}
        fallbackName={composer.makeThisTodo ? `To Do · ${composer.todoDateStr}` : (composer.filename || 'Untitled')}
        projects={composer.projectDestinations}
        activeProjectKey={composer.activeProjectKey}
        onSelectProject={(projectKey) => { void composer.selectProject(projectKey) }}
        phone={phone}
        settingsOpen={settingsOpen}
        onSettingsOpenChange={onSettingsOpenChange}
        settings={settings}
      />

      {/* Emphatically NOT `min-w-0`. These are fixed-size icons with nothing to
          truncate, so letting the cluster shrink below its content just made it
          overflow — and an overflowing `justify-end` row spills to the *left*,
          which is how the icons ended up painted on top of the filename
          (2026-08-01). Its automatic minimum size is the icons' width, so the
          filename beside it is the thing that gives way, which is correct: the
          filename can truncate and an icon cannot. */}
      <div
        className={cn(
          'flex items-center justify-self-end gap-0.5',
          // Grid flanks share free space evenly, so the centered filename only
          // stays put while both flanks are the same width — and this one is
          // not a constant: the save badge and the manual-save button come and
          // go, and the filename visibly slid every time (2026-08-01). Pin the
          // column to the cluster's full width so its contents change inside a
          // fixed frame.
          phone && 'min-w-[7rem]',
        )}
      >
        {/* Desktop keeps the editor's controls inline on the bar; on phone they
            are portalled into the … menu, whose slot lives there instead. */}
        {/* First, so its reserved width opens into the empty bar on its left
            (see SaveStatusBlock) instead of between the controls. */}
        {saveStateBadgeBlock}
        {/* A gap, not a hairline: the status is text, not a control, and a
            line would fence it in as one more group of buttons. */}
        {!phone && <span aria-hidden="true" className="w-3 shrink-0" />}
        {!phone && <div ref={onEditorSlot} className="flex items-center" />}
        {/* One run of controls, then a hairline before New Note — a different
            *kind* of action. A gap between the text tools and the note's own
            controls was tried and read as a layout bug once Mindmap left the
            bar and only two tools remained (2026-10-29). */}
        {!isTodoMode && (
          <NoteMoodButtonBlock emotions={composer.emotions} onChange={composer.setEmotions} phoneBar={phoneBar} buttonSize={barButtonSize} />
        )}
        <NoteTagsButtonBlock tags={composer.tags} onChange={composer.setTags} open={tagsPopoverOpen} onOpenChange={setTagsPopoverOpen} phoneBar={phoneBar} />
        {isTodoMode && <AddTasksButton composer={composer} />}
        <NoteMetadataButtonBlock counts={composer.contentMeta} yaml={composer.frontmatterPreview} open={showMetaPanel} onOpenChange={setShowMetaPanel} phoneBar={phoneBar} />
        {phone && (
          <NotePhoneMenuBlock
            tagCount={composer.tags.length}
            onToggleTags={() => setTagsPopoverOpen(open => !open)}
            onToggleMetadata={() => setShowMetaPanel(open => !open)}
            onEditorSlot={onEditorSlot}
          />
        )}
        {!phone && newNoteButton && (
          <span className={cn('flex items-center', emptyNote && 'invisible')}>
            <span aria-hidden="true" className="mx-2 h-4 w-px shrink-0 bg-border" />
            {newNoteButton}
          </span>
        )}
      </div>
    </div>
    </TooltipProvider>
  )
}

// New Note view. All composer state — destination, filename, todo mode,
// content, save — lives in `useNoteComposerOrch`; this file only decides how
// it looks, and what is open.
export default function NewNoteOrch() {
  const { layout } = useUILayoutBlock()
  // Phones get a sheet instead of the floating dock — the native bottom chrome
  // already owns that edge (docs/contracts/IOS-NATIVE-CHROME.md).
  const isPhoneSurface = layout.mode === 'phone'
  // Same derivation the app shell uses, so the settings sheet reserves exactly
  // the height the bottom dock occupies rather than guessing at it.
  const shell = deriveAdaptiveShellStateBlock(layout)
  const composer = useNoteComposerOrch()
  // Not under a finger: the keyboard would come up over the page each time it is opened.
  const typing = useTypingOnOpenBlock<MarkdownRichEditorBlockHandle>({
    ready: composer.readyForTyping,
    enabled: !isPhoneSurface && layout.surface !== 'capacitor-ios',
  })

  // Note settings live behind the filename button in the title bar: the panel
  // is a popover on desktop, a bottom sheet on phone (the native bottom chrome
  // owns that edge). Never a permanently docked slab — the writing surface
  // stays edge to edge, which is the whole point of the iA layout.
  const [composerPanelOpen, setComposerPanelOpen] = useState(false)
  // A folder picked in the settings panel is recorded once the composer has
  // applied it (`rememberBrowsedDestination` reads the applied path), not per
  // click — see the effect below.
  const pickedFolderRef = useRef(false)
  // Phone only: destination is its own sheet, pushed on top of Note settings.
  const [destinationSheetOpen, setDestinationSheetOpen] = useState(false)
  const [showAiAssist, setShowAiAssist] = useState(false)
  // Portal target for the editor's own AI / Mindmap / formatting buttons, so
  // all chrome sits on the title bar's one line instead of a second strip.
  // State, not a ref: the editor must re-render once the node exists.
  const [editorControlsSlot, setEditorControlsSlot] = useState<HTMLDivElement | null>(null)

  const [saveConfirmToken, setSaveConfirmToken] = useState(0)
  const saveNow = () => { void composer.requestSave().then(() => setSaveConfirmToken(Date.now())) }

  const handleRelatedThoughtOpenPath = (relatedPath: string) => {
    openFileInNewTabOrch(relatedPath)
    composer.setMessage(`Opened ${relatedPath} in a new tab.`)
  }

  // Window-level fallback for Cmd+S. The CM6 keymap covers the editor when it
  // has focus; this covers everywhere else the caret can be — the filename
  // field, the settings panel — so the shortcut means the same thing wherever
  // you are on the page.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 's' && event.key !== 'S') return
      const isSaveChord = navigator.platform.toLowerCase().includes('mac')
        ? event.metaKey && !event.ctrlKey
        : event.ctrlKey && !event.metaKey
      if (!isSaveChord || event.altKey) return
      // Unconditional: without it Electron opens its own save dialog over the
      // note, and the browser does the same in the web build.
      event.preventDefault()
      void composer.requestSave()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [composer])

  // Full-bleed, with the toolbar collapsed behind its own toggle — the iA surface.
  const editorSurfaceBlock = (
    <MarkdownRichEditorBlock
      ref={typing.editorRef}
      onReady={typing.onEditorReady}
      value={composer.editorBody}
      valueTurn={composer.contentTurn}
      onChange={composer.setEditorBody}
      onSaveRequest={saveNow}
      currentPath={composer.targetPath ?? ''}
      placeholder={composer.makeThisTodo ? 'One task per line…' : "What's on your mind?"}
      headerControlsContainer={editorControlsSlot}
      headerControlsLayout={isPhoneSurface ? 'menu' : 'bar'}
      // Desktop: Mindmap lives in the formatting toolbar only — the bar keeps
      // AI and the toolbar toggle (2026-10-29). The phone's ⋯ menu keeps it.
      headerMindmap={isPhoneSurface}
      aiPanelOpen={showAiAssist}
      onAiPanelOpenChange={setShowAiAssist}
      aiAssistScope="new_thought"
      aiAssistUseCase="new_thought.assist"
      aiAssistDisabled={composer.saving || composer.loadingTargetContent}
      aiAssistHelperText="Suggestions apply inline. Configure provider/model in AI Settings."
      onRelatedThoughtOpenPath={handleRelatedThoughtOpenPath}
      typographyProfile="focus"
      // Without this the focus profile keeps its 76ch measure — ~770px of
      // monospace centered in a 390px viewport, so half of every line hung off
      // the left edge of the phone (2026-08-01). It also drops the header
      // controls to glyphs, which is what keeps them off the filename.
      compactMobile={isPhoneSurface}
      focusKeyboardInsetPx={layout.keyboardInset}
      className="h-full rounded-none border-0"
    />
  )

  // The bottom dock goes away while the settings sheet is open, so the sheet
  // leaves room for the safe area only.
  useNativeChromeImmersionBlock(isPhoneSurface && composerPanelOpen)
  const sheetBottomPadPx = Math.max(shell.bottomInset, 12)

  useEffect(() => {
    if (!pickedFolderRef.current) return
    pickedFolderRef.current = false
    composer.rememberBrowsedDestination()
    // Keyed on the applied path only: the callback identity changes with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composer.destinationPath])

  const suggestedFolders = suggestedFoldersBlock({
    current: composer.destinationPath,
    recent: composer.recentDestinations,
    mostUsed: composer.mostUsedDestinations.map(entry => entry.path),
    browsed: composer.browsedDestinations,
  })

  const noteConfigBlock = (
    <NoteSettingsPanelBlock
      isTodo={composer.makeThisTodo}
      filename={composer.filename}
      onFilenameChange={composer.setFilename}
      todoDate={composer.todoDateStr}
      onTodoDateChange={composer.setTodoDateStr}
      todoItemCount={composer.todoItemCount}
      noteKind={composer.noteKind}
      onNoteKindChange={composer.setNoteKind}
      folder={composer.destinationPath}
      suggestedFolders={suggestedFolders}
      onPickFolder={(path) => {
        pickedFolderRef.current = true
        void composer.applyDestinationPath(path)
      }}
      loadingTarget={composer.loadingTargetContent}
      touch={isPhoneSurface}
      onOpenFolderSheet={isPhoneSurface ? () => setDestinationSheetOpen(true) : undefined}
    />
  )

  // Pushed on top of the settings sheet, so Cancel returns there rather than
  // dismissing the stack. Gated on `composerPanelOpen` too: the only way in is
  // through that sheet, and leaving it mounted after the parent closed would
  // strand a full-screen surface with nothing behind it.
  const destinationSheetBlock = (isPhoneSurface && composerPanelOpen && destinationSheetOpen) ? (
    <DestinationPickerSheetBlock
      value={composer.destinationPath}
      onChange={composer.applyDestinationPath}
      onClose={() => setDestinationSheetOpen(false)}
      projectDestinations={composer.projectDestinations}
      activeProjectKey={composer.activeProjectKey}
      onSelectProject={composer.selectProject}
      mostUsedDestinations={composer.mostUsedDestinations}
      recentDestinations={composer.recentDestinations}
      // Same dock reservation the settings sheet makes, plus the keyboard the
      // search field summons — it is pinned to the bottom edge, so it is the
      // one control that has to move out of the keyboard's way itself.
      bottomInsetPx={Math.max(sheetBottomPadPx, layout.keyboardInset)}
    />
  ) : null

  return (
    // `ltm-page-flush-top`: this page paints its own status-bar strip (the
    // title bar's top padding), so the shell must not reserve one above it.
    <div className="ltm-newthought-shell ltm-page-flush-top flex h-full min-h-0 w-full" data-ltm-corner-paper="editor">
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <NoteTitleBar
          composer={composer}
          phone={isPhoneSurface}
          settings={noteConfigBlock}
          settingsOpen={composerPanelOpen}
          onSettingsOpenChange={setComposerPanelOpen}
          onEditorSlot={setEditorControlsSlot}
          onSaveNow={saveNow}
          saveConfirmToken={saveConfirmToken}
          onNewNote={() => { void composer.startNewNote().then(typing.takeTyping) }}
        />
        {/* The editor owns the whole area. Config floats over it
            (desktop pill) or arrives as a sheet (phone) — never a docked
            slab, so the writing surface runs edge to edge.

            The top padding clears the title bar, whose phone height includes
            the status-bar strip it now owns. Keep the two in step. */}
        <div
          className={cn(
            'absolute inset-0 flex min-h-0 flex-col',
            isPhoneSurface ? 'pt-[calc(3.5rem+var(--ltm-safe-top))]' : 'pt-11',
          )}
        >
          <NoteNoticesBlock message={composer.message} messageStays={composer.messageStays} error={composer.error} onDismiss={() => composer.setMessage(null)} />
          <div className="relative flex min-h-0 flex-1 flex-col">
            <NoteDraftBannerBlock
              drafts={composer.recoverableDrafts} besideFile={composer.draftsBesideFile} phone={isPhoneSurface}
              onRestore={composer.recoverDraft} onDiscard={(id) => { void composer.discardDraft(id) }}
            />
            <div className="min-h-0 flex-1">
              {editorSurfaceBlock}
            </div>
          </div>
          {isPhoneSurface && composerPanelOpen && (
            <NoteSettingsSheetBlock bottomPadPx={sheetBottomPadPx} onClose={() => setComposerPanelOpen(false)}>
              {noteConfigBlock}
            </NoteSettingsSheetBlock>
          )}
          {destinationSheetBlock}
        </div>
      </div>
    </div>
  )
}
