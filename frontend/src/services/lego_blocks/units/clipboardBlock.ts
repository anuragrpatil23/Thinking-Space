// The one way to put text on the clipboard. The Clipboard API first; where a
// runtime lacks it, a hidden textarea and execCommand. Empty or blank text is
// not copied. Throws when neither way works, so the caller can say so.
export async function copyTextToClipboardBlock(text: string): Promise<void> {
  if (!text.trim()) return

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }

  if (typeof document === 'undefined') {
    throw new Error('Clipboard API is unavailable in this runtime.')
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  const copied = document.execCommand('copy')
  document.body.removeChild(textarea)
  if (!copied) {
    throw new Error('Failed to copy text to clipboard.')
  }
}
