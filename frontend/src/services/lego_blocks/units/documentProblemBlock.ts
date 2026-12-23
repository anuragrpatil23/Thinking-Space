// What the document readers (PDF, spreadsheet, zip) say when they cannot read
// a file, and the shape they share. Crosses three processes (the reader
// window, main, the page), so a problem travels as text: "[problem] message".

export type DocumentProblemKindBlock = 'needs-password' | 'unreadable' | 'not-pdf' | 'not-sheet' | 'not-zip' | 'too-large' | 'not-desktop' | 'outside-tab'

export class DocumentError extends Error {
  readonly problem: DocumentProblemKindBlock
  constructor(problem: DocumentProblemKindBlock, message: string) {
    super(message)
    this.name = 'DocumentError'
    this.problem = problem
  }
}

/** The name it had until 2026-12-23: the same class, so what is written with it goes on working. */
export { DocumentError as DocumentProblemBlock }

/** A saved password, as main hands it to the reader window. Never reaches a tab's page. */
export interface DocumentPasswordBlock {
  label: string
  value: string
}

/** Which saved password opened a file: its label only, never its value. */
export type DocumentOpenedWithBlock = 'none' | { label: string }

const KINDS: DocumentProblemKindBlock[] = ['needs-password', 'unreadable', 'not-pdf', 'not-sheet', 'not-zip', 'too-large', 'not-desktop', 'outside-tab']

/** "[needs-password] None of …", for sending across a process boundary. */
export function encodeDocumentProblemBlock(error: unknown): string {
  if (error instanceof DocumentError) return `[${error.problem}] ${error.message}`
  return `[unreadable] ${error instanceof Error ? error.message : String(error)}`
}

/** Back from text to a DocumentError. Electron prefixes IPC errors with its own words, so the tag is found anywhere. */
export function decodeDocumentProblemBlock(error: unknown): DocumentError {
  if (error instanceof DocumentError) return error
  const text = error instanceof Error ? error.message : String(error)
  const found = /\[([a-z-]+)\] ([\s\S]*)$/.exec(text)
  if (found && (KINDS as string[]).includes(found[1])) return new DocumentError(found[1] as DocumentProblemKindBlock, found[2])
  return new DocumentError('unreadable', text)
}
