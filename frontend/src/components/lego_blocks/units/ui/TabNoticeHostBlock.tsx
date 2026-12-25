import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { NOTICE_PLACE_CLASS_BLOCK, NOTICE_PLACE_TOP_CLASS_BLOCK, NoticeLineBlock } from '@/components/lego_blocks/units/ui/NoticeLineBlock'
import { overlayInsetsBlock } from '@/services/lego_blocks/units/placeOverlayBlock'
import {
  dismissTabNoticeBlock,
  getTabNoticesBlock,
  subscribeTabNoticesBlock,
  type TabNoticeBlock,
} from '@/services/lego_blocks/units/tabNoticeBlock'

/** How much longer a notice stays whose Undo is about to be pressed. */
const NOTICE_IN_HAND_MS = 2000

function TabNoticeItem({ notice }: { notice: TabNoticeBlock }) {
  const own = useRef<HTMLDivElement>(null)
  useEffect(() => { notice.onShown?.() }, [notice])
  useEffect(() => {
    // With the pointer on it, or the focus in it, it does not go away under the person's hand.
    const end = () => {
      if (own.current?.contains(document.activeElement) || own.current?.matches(':hover')) timer = window.setTimeout(end, NOTICE_IN_HAND_MS)
      else dismissTabNoticeBlock(notice.id)
    }
    let timer = window.setTimeout(end, notice.durationMs)
    return () => window.clearTimeout(timer)
  }, [notice.id, notice.durationMs])
  return <div ref={own} className="contents"><NoticeLineBlock text={notice.text} tone={notice.tone} action={notice.action} onDismiss={() => dismissTabNoticeBlock(notice.id)} /></div>
}

/** The room the notices may take at the foot, with a line of the text being typed kept clear above them. */
const FOOT_ROOM_PX = 150

/** The line being typed stands where the notices would. */
function isTypingAtFoot(): boolean {
  const field = document.activeElement
  if (!(field instanceof HTMLElement)) return false
  const isRichText = field.isContentEditable
  if (!isRichText && !(field instanceof HTMLTextAreaElement) && !(field instanceof HTMLInputElement)) return false
  const at = isRichText ? document.getSelection()?.focusNode ?? null : null
  // An editor's line is an element of its own; a field is its own line.
  const line = at instanceof HTMLElement ? at : at?.parentElement ?? field
  return line.getBoundingClientRect().bottom > window.innerHeight - overlayInsetsBlock().bottom - FOOT_ROOM_PX
}

/** True once the typing has come to the foot, and then until the notices have gone: they do not jump back and forth. */
function useKeepsClearOfTyping(hasNotices: boolean): boolean {
  const [isAtTop, setAtTop] = useState(false)
  useLayoutEffect(() => {
    if (!hasNotices) return setAtTop(false)
    const look = () => { if (isTypingAtFoot()) setAtTop(true) }
    look()
    document.addEventListener('selectionchange', look)
    return () => document.removeEventListener('selectionchange', look)
  }, [hasNotices])
  return isAtTop
}

function TabNoticesBlock() {
  const notices = useSyncExternalStore(subscribeTabNoticesBlock, getTabNoticesBlock, getTabNoticesBlock)
  const isAtTop = useKeepsClearOfTyping(notices.length > 0)
  // The place stands there before a notice comes: a screen reader hears what is put into it, and not one that arrives with its words.
  return createPortal(
    <div aria-live="polite" className={isAtTop ? NOTICE_PLACE_TOP_CLASS_BLOCK : NOTICE_PLACE_CLASS_BLOCK}>
      {notices.map(notice => <TabNoticeItem key={notice.id} notice={notice} />)}
    </div>,
    document.body,
  )
}

/** How many pages in front draw the notices by themselves. */
let drawing = 0
const listeners = new Set<() => void>()
const changeDrawing = (by: number) => { drawing += by; for (const listener of [...listeners]) listener() }
const subscribeDrawing = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

/** Draws the notices from `showTabNoticeBlock`. TabWorkspaceBlock includes it; a tab never adds one. */
export function TabNoticeHostBlock() {
  // Every mounted tab has a host, and tabs stay mounted behind the others: only the tab in front draws them.
  const shown = useRouteActivityBlock()
  useLayoutEffect(() => {
    if (!shown) return
    changeDrawing(1)
    return () => changeDrawing(-1)
  }, [shown])
  return shown && typeof document !== 'undefined' ? <TabNoticesBlock /> : null
}

/** In the app's frame, once: for every page that draws none itself (a new note, an open note, the graph), or what is said there is seen by nobody. */
export function AppNoticeHostBlock() {
  const isPageDrawing = useSyncExternalStore(subscribeDrawing, () => drawing > 0, () => false)
  return isPageDrawing || typeof document === 'undefined' ? null : <TabNoticesBlock />
}
