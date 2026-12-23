/* What a reader says when a file does not open: what is wrong with the file
   and what to do, not the parser's own words ("End of central directory not
   found"). A message already written for a person passes through. */
export function readerProblemTextBlock(error: unknown, kind: 'pdf' | 'epub'): string {
  const text = error instanceof Error ? error.message : String(error ?? '')
  const name = error instanceof Error ? error.name : ''
  const what = kind === 'pdf' ? 'PDF' : 'book'
  if (name === 'NotFoundError' || /ENOENT|no such file|could not be found|does not exist/i.test(text)) {
    return 'This file is not here any more. It may have been moved, renamed or deleted, or it has not finished syncing to this device.'
  }
  if (/size is zero bytes|file is empty|^File not found$/i.test(text)) return 'This file is empty. If it is still downloading or syncing, open it again when that is done.'
  if (name === 'PasswordException' || /no password given|incorrect password/i.test(text)) return 'This PDF is protected with a password, so it cannot be shown here.'
  if (
    /invalid pdf structure|end of central directory|not a zip|corrupt|unsupported file|file type not supported|container file|No package document|XML parsing error|invalid zip/i.test(text)
    || name === 'InvalidPDFException' || name === 'UnsupportedTypeError'
  ) {
    return `This ${what} could not be opened. The file is damaged or incomplete, or it is not really ${kind === 'pdf' ? 'a PDF' : 'an EPUB'}. Try downloading it again.`
  }
  return text || `This ${what} could not be opened.`
}
