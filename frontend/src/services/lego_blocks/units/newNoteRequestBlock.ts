// "Start a new note", said to the New Note page. It may not be there yet (its code comes when it is
// first opened), so what was asked waits for it.

/** The folder it goes to, for this one note; null for where new notes go. */
type FolderBlock = string | null

let asked: { folder: FolderBlock } | null = null
let answer: (() => void) | null = null

export function askForNewNoteBlock(folder: FolderBlock = null): void {
  asked = { folder }
  answer?.()
}

/** The page is there: `start` runs for each new note asked for, also for one asked before. */
export function answerNewNoteBlock(start: (folder: FolderBlock) => void): () => void {
  const take = () => {
    if (!asked) return
    const { folder } = asked
    asked = null
    start(folder)
  }
  answer = take
  take()
  return () => { if (answer === take) answer = null }
}

let typingAsked = false
let answerTyping: (() => void) | null = null

/** New note was touched in the rail or the drawer: the page decides whether the keyboard comes. */
export function askForTypingBlock(): void {
  typingAsked = true
  answerTyping?.()
}

export function answerTypingBlock(take: () => void): () => void {
  const run = () => {
    if (!typingAsked) return
    typingAsked = false
    take()
  }
  answerTyping = run
  run()
  return () => { if (answerTyping === run) answerTyping = null }
}
