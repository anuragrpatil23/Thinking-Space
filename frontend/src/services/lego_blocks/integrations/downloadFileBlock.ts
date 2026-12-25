import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'

/**
 * Hands the person a file. Every download goes through here: in the iPhone and iPad app a link with
 * `download` does nothing and says nothing, so there the system's share sheet takes the file (Save to
 * Files, AirDrop, Mail). Call it straight from the tap: after a wait the system refuses to open the sheet.
 */
export function downloadFileBlock(fileName: string, parts: BlobPart[], mimeType: string): void {
  if (isCapacitorNative()) {
    void shareFile(new File(parts, fileName, { type: mimeType }))
    return
  }
  const url = URL.createObjectURL(new Blob(parts, { type: mimeType }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

async function shareFile(file: File): Promise<void> {
  try {
    await navigator.share({ files: [file] })
  } catch (error) {
    if ((error as { name?: string } | null)?.name === 'AbortError') return // put away without a choice
    tellFailureBlock(`${file.name} could not be handed over.`, error, 'Download')
  }
}
