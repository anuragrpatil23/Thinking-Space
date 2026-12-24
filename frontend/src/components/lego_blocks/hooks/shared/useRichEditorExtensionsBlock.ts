import { useEffect, useMemo, useRef } from 'react'
import { EditorState, Prec, type Extension } from '@codemirror/state'
import { EditorView, keymap, placeholder as cmPlaceholder } from '@codemirror/view'
import type { useEditorSlashMenuBlock } from '@/components/lego_blocks/hooks/shared/useEditorSlashMenuBlock'
import type { useInlineDiffReviewBlock } from '@/components/lego_blocks/hooks/shared/useInlineDiffReviewBlock'
import type { useWikilinkPickerBlock } from '@/components/lego_blocks/hooks/shared/useWikilinkPickerBlock'
import { editorBasicSetupBlock } from '@/components/lego_blocks/units/editorBasicSetupBlock'
import type { resolveEditorLanguageBlock } from '@/components/lego_blocks/units/editorLanguageBlock'
import { createFocusTypographyThemeBlock } from '@/components/lego_blocks/units/iaTypographyProfileBlock'
import { keepPlaceOnNewValueBlock } from '@/components/lego_blocks/units/keepPlaceOnNewValueBlock'
import { editorPointerAndPasteBlock, markdownLivePreviewBlock } from '@/components/lego_blocks/units/richEditorExtensionsBlock'
import { richEditorThemeBlock } from '@/components/lego_blocks/units/richEditorThemeBlock'
import { createSelectionMatchLayerBlock } from '@/components/lego_blocks/units/selectionMatchLayerBlock'

/** How one editor looks: which grammar, prose or code, and for which screen. */
export interface RichEditorLookBlock {
  editorLanguage: ReturnType<typeof resolveEditorLanguageBlock>
  isMarkdown: boolean
  /** The writing surface: its own type and measure. */
  focusProfile: boolean
  /** The writing surface in the document's own face, not the typewriter's. */
  readingFace: boolean
  proseEditing: boolean
  isIphoneRuntime: boolean
}

/** What CodeMirror is given: its look, keys, pointer and marks. Every new array costs a full reconfigure, so it changes only with what it is made of. */
export function useRichEditorExtensionsBlock({ look, compactMobile, placeholder, currentPath, onSaveRequest, onOpenWikilink, onContextMenu: setContextMenu, onCursorLine, review, slash, wikilink, find }: {
  look: RichEditorLookBlock
  compactMobile: boolean
  placeholder: string
  currentPath: string
  onSaveRequest: (() => void) | undefined
  onOpenWikilink: ((target: string, openInNewTab: boolean) => void) | undefined
  /** The same function every time, as `onCursorLine`. */
  onContextMenu: Parameters<typeof editorPointerAndPasteBlock>[0]['onContextMenu']
  onCursorLine: (line: number) => void
  review: ReturnType<typeof useInlineDiffReviewBlock>
  slash: ReturnType<typeof useEditorSlashMenuBlock>
  wikilink: ReturnType<typeof useWikilinkPickerBlock>
  find: Extension | null | undefined
}) {
  const { editorLanguage, isMarkdown, focusProfile, readingFace, proseEditing, isIphoneRuntime } = look
  const { render: inlineDiffRender, decorations: inlineDiffDecorations } = review
  const currentPathRef = useRef(currentPath)
  useEffect(() => { currentPathRef.current = currentPath }, [currentPath])
  // Read through a ref so the keymap extension never has to be rebuilt (which
  // would tear down and remount the editor state) when the handler identity
  // changes.
  const onSaveRequestRef = useRef(onSaveRequest)
  useEffect(() => { onSaveRequestRef.current = onSaveRequest }, [onSaveRequest])
  const onOpenWikilinkRef = useRef(onOpenWikilink)
  useEffect(() => { onOpenWikilinkRef.current = onOpenWikilink }, [onOpenWikilink])

  const extensions = useMemo(() => {
    const uiTheme = richEditorThemeBlock({ compactMobile, focusProfile, isIphoneRuntime, proseEditing })
    // After uiTheme, so the profile's measure, font and padding win and the rest stays.
    const focusTheme = focusProfile ? [createFocusTypographyThemeBlock({ compact: compactMobile, readingFace })] : []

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
        onCursorLine(nextLine)
      }),
      slash.listener,
      wikilink.listener,
      editorPointerAndPasteBlock({ currentPathRef, onOpenWikilinkRef, onContextMenu: setContextMenu }),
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
      ...(isMarkdown ? [markdownLivePreviewBlock({ focusProfile, currentPathRef })] : []),
      ...focusTheme,
      ...(find ? [find] : []),
    ]
    return nextExtensions
    // `focusKeyboardInsetPx` is deliberately NOT a dependency: every identity
    // change here costs a full `StateEffect.reconfigure` (react-codemirror
    // reconfigures whenever the extension array changes), which recompiles
    // every theme in the set and mounts another `<style>` element. The
    // keyboard inset moves several times per keyboard animation, so wiring it
    // in here stalled the first tap and leaked stylesheets for the rest of the
    // session. It rides `FOCUS_KEYBOARD_INSET_VAR_BLOCK` on the root instead.
  }, [compactMobile, editorLanguage, isIphoneRuntime, proseEditing, focusProfile, readingFace, inlineDiffDecorations, inlineDiffRender, placeholder, find, isMarkdown, slash.keys, slash.listener, wikilink.listener, setContextMenu, onCursorLine])

  const basicSetup = useMemo(() => editorBasicSetupBlock({ isIphoneRuntime, proseEditing }), [isIphoneRuntime, proseEditing])

  return { extensions, basicSetup }
}
