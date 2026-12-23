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

/** Puts a picture that is on the page on the clipboard, as a PNG at its own size. Call it in the click itself: Safari allows it nowhere else. */
export async function copyPictureToClipboardBlock(picture: HTMLImageElement): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error('Pictures cannot be copied here.')
  const png = new Promise<Blob>((resolve, reject) => {
    const canvas = document.createElement('canvas')
    // One made of lines may have no size of its own.
    canvas.width = picture.naturalWidth || picture.width
    canvas.height = picture.naturalHeight || picture.height
    canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('The picture is too large to copy.'))), 'image/png')
  })
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
}
