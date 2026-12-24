import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { imageDocumentMimeFromPathBlock, isHeicImagePathBlock } from '@/services/lego_blocks/units/imageDocumentPathBlock'

export async function readImageDocumentOrch(path: string): Promise<{
  path: string
  bytes: Uint8Array
  size: number
  mime: string
}> {
  const fs = getVaultFS()
  const bytes = await fs.readBytes(path)
  let size = bytes.byteLength
  try {
    const stat = await fs.stat(path)
    if (Number.isFinite(stat.size) && stat.size > 0) {
      size = stat.size
    }
  } catch {
    // Some runtimes/filesystems can read bytes even when stat metadata is flaky.
    // Keep image viewing resilient by falling back to byte length.
  }
  return {
    path,
    bytes,
    size,
    mime: imageDocumentMimeFromPathBlock(path),
  }
}

/** A picture in the vault as something an `<img>` can show. An iPhone's HEIC, which most browsers cannot, comes as PNG. */
export async function readImageBlobOrch(path: string): Promise<{ blob: Blob; isConvertedFromHeic: boolean }> {
  const { bytes, mime } = await readImageDocumentOrch(path)
  const blob = new Blob([Uint8Array.from(bytes)], { type: mime })
  if (!isHeicImagePathBlock(path)) return { blob, isConvertedFromHeic: false }
  const { default: heic2any } = await import('heic2any')
  const converted = await heic2any({ blob, toType: 'image/png' })
  return { blob: Array.isArray(converted) ? converted[0] : converted, isConvertedFromHeic: true }
}
