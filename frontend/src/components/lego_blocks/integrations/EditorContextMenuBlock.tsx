import type { RefObject } from 'react'
import type { EditorView } from '@codemirror/view'

import {
  CONTEXT_MENU_COMMAND_IDS_BLOCK,
  getEditorCommandBlock,
  type EditorPatchFactoryBlock,
} from '@/components/lego_blocks/units/editorCommandsBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'

/** The right-click menu of the note editor: the clipboard, then the formatting commands. */
export default function EditorContextMenuBlock({ x, y, hasSelection, editorViewRef, applyPatch, onClose }: {
  x: number
  y: number
  hasSelection: boolean
  editorViewRef: RefObject<EditorView | null>
  applyPatch: (patch: EditorPatchFactoryBlock) => void
  onClose: () => void
}) {
  return (
    <ContextMenuBlock
      position={{ x, y }}
      onClose={onClose}
      entries={[
        {
          key: 'cut',
          label: 'Cut',
          disabled: !hasSelection,
          onClick: () => {
            const view = editorViewRef.current
            if (!view) return
            const { from, to } = view.state.selection.main
            const text = view.state.sliceDoc(from, to)
            void navigator.clipboard.writeText(text).catch(() => {})
            view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from } })
            view.focus()
          },
        },
        {
          key: 'copy',
          label: 'Copy',
          disabled: !hasSelection,
          onClick: () => {
            const view = editorViewRef.current
            if (!view) return
            const { from, to } = view.state.selection.main
            void navigator.clipboard.writeText(view.state.sliceDoc(from, to)).catch(() => {})
          },
        },
        {
          key: 'paste',
          label: 'Paste',
          onClick: () => {
            const view = editorViewRef.current
            if (!view) return
            void navigator.clipboard.readText().then((text) => {
              const { from, to } = view.state.selection.main
              view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } })
              view.focus()
            }).catch(() => {})
          },
        },
        { key: 'sep1', kind: 'separator' },
        ...CONTEXT_MENU_COMMAND_IDS_BLOCK.flatMap((id) => {
          const command = getEditorCommandBlock(id)
          if (!command) return []
          return [{
            key: command.id,
            label: command.label,
            onClick: () => applyPatch(command.patch),
          }]
        }),
      ] satisfies ContextMenuEntryBlock[]}
    />
  )
}
