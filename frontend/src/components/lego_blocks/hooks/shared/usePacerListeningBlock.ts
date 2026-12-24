import { useEffect, useRef, type RefObject } from 'react'
import type { ReadingPacerSurfaceBlock } from '@/components/lego_blocks/units/readingPacerSurfaceBlock'

const isTyping = (target: EventTarget | null) => {
  const element = target as HTMLElement | null
  if (!element || !element.closest) return false
  if (element.closest('input, textarea, select')) return true
  return element.isContentEditable && element.closest('[contenteditable="true"]') !== null
}

export interface PacerListenersBlock {
  /** A key, a tap, a wheel: somebody is there. */
  onHuman: () => void
  /** The text may have moved. Returns false when the pacer moved it itself. */
  onMoved: () => boolean
  /** A key without modifiers, outside a field. Returns whether it was the pacer's. */
  onKey: (key: string) => boolean
  /** A tap on the text, in this window's coordinates. */
  onTap: (x: number, y: number) => void
  /** The app went into the background. */
  onHidden: () => void
}

/** Hears the reader for the pacer, only while it is on: keys, taps and scrolls,
    in this window and in every frame the reader's text is in (a book's pages
    are iframes). */
export function usePacerListeningBlock(on: boolean, surfaceRef: RefObject<ReadingPacerSurfaceBlock>, listeners: PacerListenersBlock): void {
  const listenersRef = useRef(listeners)
  listenersRef.current = listeners

  useEffect(() => {
    if (!on) return
    const docs = new Set<Document>([document])
    let frame = 0
    let settle = 0
    const roots = () => surfaceRef.current?.roots() ?? []
    const offsetOf = (doc: Document) => {
      const entry = roots().find(r => (r.root.ownerDocument ?? r.root) === doc)
      return entry ? { x: entry.offsetX, y: entry.offsetY } : { x: 0, y: 0 }
    }
    const follow = () => { if (listenersRef.current.onMoved()) bindFrames() }
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => { frame = 0; follow() })
    }
    const human = () => listenersRef.current.onHuman()
    const later = () => { window.clearTimeout(settle); settle = window.setTimeout(follow, 600) }
    const onKey = (event: KeyboardEvent) => {
      human()
      later()
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
      if (listenersRef.current.onKey(event.key)) { event.preventDefault(); event.stopPropagation() }
    }
    const onClick = (event: MouseEvent) => {
      const doc = (event.target as Node | null)?.ownerDocument ?? document
      const target = event.target as HTMLElement | null
      if (target?.closest?.('a, button, input, textarea, select, [role="button"], [data-pacer-control]')) return
      if ((doc.getSelection()?.toString() ?? '').trim()) return
      const { x, y } = offsetOf(doc)
      listenersRef.current.onTap(event.clientX + x, event.clientY + y)
    }
    const bind = (doc: Document) => {
      doc.addEventListener('keydown', onKey, true)
      doc.addEventListener('pointerdown', human, true)
      doc.addEventListener('wheel', human, { capture: true, passive: true })
      doc.addEventListener('touchstart', human, { capture: true, passive: true })
      doc.addEventListener('pointerup', later, true)
      doc.addEventListener('scroll', onScroll, { capture: true, passive: true })
      doc.addEventListener('click', onClick)
    }
    const unbind = (doc: Document) => {
      doc.removeEventListener('keydown', onKey, true)
      doc.removeEventListener('pointerdown', human, true)
      doc.removeEventListener('wheel', human, true)
      doc.removeEventListener('touchstart', human, true)
      doc.removeEventListener('pointerup', later, true)
      doc.removeEventListener('scroll', onScroll, true)
      doc.removeEventListener('click', onClick)
    }
    const bindFrames = () => {
      for (const entry of roots()) {
        const doc = entry.root.nodeType === Node.DOCUMENT_NODE ? (entry.root as Document) : entry.root.ownerDocument
        if (doc && !docs.has(doc)) { docs.add(doc); bind(doc) }
      }
    }
    const onHidden = () => { if (document.visibilityState === 'hidden') listenersRef.current.onHidden() }
    bind(document)
    bindFrames()
    window.addEventListener('resize', onScroll)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(settle)
      window.removeEventListener('resize', onScroll)
      document.removeEventListener('visibilitychange', onHidden)
      for (const doc of docs) unbind(doc)
    }
  }, [on, surfaceRef])
}
