// "Start a new note", said to the New Note page. It may not be there yet (its code comes when it is
// first opened), so what was asked waits for it.

let isAsked = false
let answer: (() => void) | null = null

export function askForNewNoteBlock(): void {
  isAsked = true
  answer?.()
}

/** The page is there: `start` runs for each new note asked for, also for one asked before. */
export function answerNewNoteBlock(start: () => void): () => void {
  const take = () => {
    if (!isAsked) return
    isAsked = false
    start()
  }
  answer = take
  take()
  return () => { if (answer === take) answer = null }
}
