// Something done with one click, held back for a few seconds with an Undo beside it. Nothing has been
// sent until the moment is over, so undoing it leaves no trace. For what cannot be put back once it is
// done (a message, a change on a website). What is only a record needs none: the data hooks undo by themselves.
//
// Closing the app is not undoing: the moment ends then, and it goes on. But what is sent while the app closes may
// not arrive. So words the person typed stay kept (useTabDraftBlock) until the sending itself has worked.
import { showTabNoticeBlock } from './tabNoticeBlock'

export const TAB_UNDO_MS_BLOCK = 8000

export interface TabUndoBlock {
  /** True once the moment is over, false when it was undone. */
  goesOn: Promise<boolean>
  /** Go on now, without waiting for the rest of it: the page is being left. */
  letGo: () => void
}

export function openTabUndoBlock(text: string): TabUndoBlock {
  let end: (goesOn: boolean) => void = () => undefined
  let isOver = false
  const goesOn = new Promise<boolean>((resolve) => { end = (value) => { isOver = true; resolve(value) } })
  const finish = (value: boolean) => {
    clearTimeout(timer)
    window.removeEventListener('pagehide', leave)
    end(value)
  }
  const leave = () => finish(true)
  const timer = setTimeout(leave, TAB_UNDO_MS_BLOCK)
  window.addEventListener('pagehide', leave)
  showTabNoticeBlock({
    text,
    durationMs: TAB_UNDO_MS_BLOCK,
    action: { label: 'Undo', run: () => { if (isOver) showTabNoticeBlock({ text: 'It was done already.' }); else finish(false) } },
  })
  return { goesOn, letGo: () => finish(true) }
}
