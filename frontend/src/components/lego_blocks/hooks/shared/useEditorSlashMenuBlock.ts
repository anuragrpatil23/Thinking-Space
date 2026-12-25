// The `/` menu of the note editor: when it is open, what it lists, and the keys
// that are its own while it is. How it looks is `EditorSlashCommandMenuBlock`.

import { useCallback, useEffect, useId, useMemo, useRef, useState, type MutableRefObject, type RefObject } from 'react'
import { Prec } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'

import {
  editorSlashRowIdBlock,
  filterEditorCommandsBlock,
  flattenEditorCommandSectionsBlock,
  type EditorCommandBlock,
  type EditorPatchFactoryBlock,
} from '@/components/lego_blocks/units/editorCommandsBlock'
import { openSlashQueryBlock, slashCommandQueryBlock } from '@/components/lego_blocks/units/editorOpenQueryBlock'
import type { EditorSlashMenuPositionBlock } from '@/components/lego_blocks/units/EditorSlashCommandMenuBlock'

interface MenuKeys {
  isOpen: () => boolean
  move: (delta: number) => void
  accept: () => boolean
  close: () => void
}

// Before CodeMirror's own: Enter would make a new line, Tab would indent.
// Closed, each passes the key on.
const menuKeys = (nav: MutableRefObject<MenuKeys>) => Prec.highest(keymap.of([
  {
    key: 'ArrowDown',
    run: () => {
      if (!nav.current.isOpen()) return false
      nav.current.move(1)
      return true
    },
  },
  {
    key: 'ArrowUp',
    run: () => {
      if (!nav.current.isOpen()) return false
      nav.current.move(-1)
      return true
    },
  },
  {
    key: 'Enter',
    run: () => {
      if (!nav.current.isOpen()) return false
      return nav.current.accept()
    },
  },
  {
    key: 'Tab',
    run: () => {
      if (!nav.current.isOpen()) return false
      return nav.current.accept()
    },
  },
  {
    key: 'Escape',
    run: () => {
      if (!nav.current.isOpen()) return false
      nav.current.close()
      return true
    },
  },
]))

/** Anchors the panel to the caret, in coordinates relative to the editor root
 *  (which is `position: relative`). Flips above the caret when the panel would
 *  not fit below — measured against the root, not the window, because the
 *  editor is often a bounded pane rather than the full page. */
function menuPosition(view: EditorView, root: HTMLElement, from: number): EditorSlashMenuPositionBlock | null {
  const coords = view.coordsAtPos(from)
  if (!coords) return null

  const rootRect = root.getBoundingClientRect()
  const PANEL_MAX_HEIGHT = 304 // matches max-h-[19rem] in the menu
  const GAP = 6
  const PANEL_WIDTH = 312 // matches w-[19.5rem]

  const left = Math.max(
    8,
    Math.min(coords.left - rootRect.left, rootRect.width - PANEL_WIDTH - 8),
  )
  const spaceBelow = rootRect.bottom - coords.bottom
  if (spaceBelow < PANEL_MAX_HEIGHT + GAP) {
    return { left, bottom: rootRect.bottom - coords.top + GAP }
  }
  return { left, top: coords.bottom - rootRect.top + GAP }
}

/** The caret stays in the note, so VoiceOver hears the marked row only if the note points at it. */
function usePointAtRowBlock(editorViewRef: RefObject<EditorView | null>, isShown: boolean, id: string, activeId: string | null) {
  useEffect(() => {
    const note = editorViewRef.current?.contentDOM
    if (!isShown || !note) return
    note.setAttribute('aria-controls', id)
    if (activeId) note.setAttribute('aria-activedescendant', editorSlashRowIdBlock(id, activeId))
    return () => { for (const name of ['aria-controls', 'aria-activedescendant']) note.removeAttribute(name) }
  }, [activeId, editorViewRef, id, isShown])
}

export function useEditorSlashMenuBlock({ enabled, editorViewRef, editorRootRef, applyPatch }: {
  /** Off in a code file, where a `/` is a `/`. */
  enabled: boolean
  editorViewRef: RefObject<EditorView | null>
  /** The menu is placed in here. */
  editorRootRef: RefObject<HTMLElement | null>
  applyPatch: (patch: EditorPatchFactoryBlock) => void
}) {
  /** Null when the menu is closed. */
  const [query, setQuery] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [position, setPosition] = useState<EditorSlashMenuPositionBlock | null>(null)
  /** Where the open menu's `/` is; null when it is closed, also by Escape. */
  const openAtRef = useRef<number | null>(null)

  const sections = useMemo(() => (query == null ? [] : filterEditorCommandsBlock(query)), [query])
  const commands = useMemo(() => flattenEditorCommandSectionsBlock(sections), [sections])

  const close = useCallback(() => {
    openAtRef.current = null
    setQuery(null)
    setActiveId(null)
    setPosition(null)
  }, [])

  // Typing narrows the list, so the active row can go. The first match then
  // takes its place, and Enter means something at every key.
  useEffect(() => {
    if (query == null) return
    setActiveId(prev => (prev && commands.some(({ id }) => id === prev) ? prev : commands[0]?.id ?? null))
  }, [commands, query])

  const applyCommand = useCallback((command: EditorCommandBlock) => {
    const view = editorViewRef.current
    if (!view) return
    const query = slashCommandQueryBlock(view.state)
    close()
    if (!query) return

    // Two dispatches on purpose: drop the `/query` text first, then let
    // `applyPatch` run against the resulting document. `applyPatch` reads
    // `view.state` fresh, so it sees the deletion — folding both into one
    // whole-document patch would mean recomputing every offset by hand.
    view.dispatch({
      changes: { from: query.from, to: query.to, insert: '' },
      selection: { anchor: query.from },
    })
    applyPatch(command.patch)
  }, [applyPatch, close, editorViewRef])

  // Set while drawing, not in an effect: the keys are set up once and read this,
  // so it has to be right before the next key.
  const nav = useRef<MenuKeys>(null!)
  nav.current = {
    isOpen: () => query != null && commands.length > 0,
    move: (delta) => {
      if (commands.length === 0) return
      const index = commands.findIndex(({ id }) => id === activeId)
      setActiveId(commands[(index + delta + commands.length) % commands.length].id)
    },
    accept: () => {
      const active = commands.find(({ id }) => id === activeId)
      if (!active) return false
      applyCommand(active)
      return true
    },
    close,
  }

  const listener = useMemo(() => EditorView.updateListener.of((update) => {
    const open = enabled ? openSlashQueryBlock(update, openAtRef.current) : null
    openAtRef.current = open?.from ?? null
    if (!open) {
      setQuery(null)
      setPosition(null)
      return
    }
    setQuery(open.query)
    if (update.docChanged || update.selectionSet || update.geometryChanged) {
      setPosition(editorRootRef.current && menuPosition(update.view, editorRootRef.current, open.from))
    }
  }), [editorRootRef, enabled])

  const keys = useMemo(() => menuKeys(nav), [])

  const id = useId()
  const isShown = query != null && position != null && commands.length > 0
  usePointAtRowBlock(editorViewRef, isShown, id, activeId)

  return {
    listener,
    keys,
    /** What the menu shows; null when there is nothing to show. */
    menu: isShown
      ? { id, sections, activeId, position, onSelect: applyCommand, onHover: setActiveId }
      : null,
  }
}
