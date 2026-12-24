// A finger's tap in the empty paper under a note's last line: writing goes on there, at the end.
// See docs/contracts/EDITOR.md, "Live preview + hold-to-edit".

import { useEffect, type RefObject } from 'react'

import { useFingerTapBlock } from '@/components/lego_blocks/hooks/shared/useFingerTapBlock'

/** The words are selected, or something is open over them: the tap puts that away and does nothing more. */
const isBusy = () => document.getSelection()?.isCollapsed === false || document.querySelector('.ltm-popover') !== null

export function useTapBelowToWriteBlock({ on, scrollRef, write }: {
  /** A note is read, and all of its text is there: its end is not known before. */
  on: boolean
  scrollRef: RefObject<HTMLElement | null>
  write: () => void
}): void {
  const hear = useFingerTapBlock({
    isBusy,
    onTap: (target, y) => {
      const text = scrollRef.current?.querySelector('[data-markdown-nav-root]')
      // Bare paper holds the text; anything else that can be tapped under it does not.
      if (on && text && target?.contains(text) && y > text.getBoundingClientRect().bottom) write()
    },
  })
  useEffect(() => {
    const paper = scrollRef.current
    if (!on || !paper) return
    // On the window, before what is open hears the same finger and goes away.
    window.addEventListener('pointerdown', hear, true)
    paper.addEventListener('click', hear)
    return () => {
      window.removeEventListener('pointerdown', hear, true)
      paper.removeEventListener('click', hear)
    }
  }, [hear, on, scrollRef])
}
