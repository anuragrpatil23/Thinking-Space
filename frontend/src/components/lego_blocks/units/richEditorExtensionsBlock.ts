// Two groups of the note editor's extensions: the live preview, and what the
// pointer and a paste do. Each is made once and reads what changes through a ref.

import type { RefObject } from 'react'
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'

import { dropFilesInNoteBlock, droppedFilesBlock } from '@/components/lego_blocks/units/dropFilesInNoteBlock'
import { pastedPictureBlock } from '@/components/lego_blocks/units/editorOpenQueryBlock'
import { findEditorLinkAtColumnBlock } from '@/components/lego_blocks/units/markdownEditorLinkClickBlock'
import { EDITOR_MARKDOWN_LOOK_BLOCK } from '@/components/lego_blocks/units/editorSyntaxColoursBlock'
import { createMarkdownInlineImageExtensionBlock } from '@/components/lego_blocks/units/markdownInlineImageExtensionBlock'
import { createMarkdownSyntaxHidingExtensionBlock } from '@/components/lego_blocks/units/markdownSyntaxHidingExtensionBlock'
import { createMarkdownTaskCheckboxExtensionBlock } from '@/components/lego_blocks/units/markdownTaskCheckboxExtensionBlock'
import { pastePictureBlock } from '@/components/lego_blocks/units/pastePictureBlock'
import { isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { readMarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'

/** For Markdown only. The settings are read at each pass, so changing one shows at once. */
export function markdownLivePreviewBlock({ focusProfile, currentPathRef }: {
  focusProfile: boolean
  currentPathRef: RefObject<string>
}): Extension {
  return [
    EDITOR_MARKDOWN_LOOK_BLOCK,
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
}

export function editorPointerAndPasteBlock({ currentPathRef, onOpenWikilinkRef, onContextMenu }: {
  currentPathRef: RefObject<string>
  onOpenWikilinkRef: RefObject<((target: string, openInNewTab: boolean) => void) | undefined>
  onContextMenu: (at: { x: number; y: number; hasSelection: boolean }) => void
}): Extension {
  return EditorView.domEventHandlers({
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
      void pastePictureBlock(picture, view, currentPathRef.current ?? '')
      return true
    },
    // From another app beside this one, or the Finder. The web app takes text only
    drop(event, view) {
      const files = isCapacitorNative() || isElectron() ? droppedFilesBlock(event.dataTransfer) : []
      if (files.length === 0) return false
      event.preventDefault()
      const at = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head
      void dropFilesInNoteBlock(files, view, currentPathRef.current ?? '', at)
      return true
    },
    contextmenu(event, view) {
      event.preventDefault()
      onContextMenu({
        x: event.clientX,
        y: event.clientY,
        hasSelection: !view.state.selection.main.empty,
      })
      return true
    },
  })
}
