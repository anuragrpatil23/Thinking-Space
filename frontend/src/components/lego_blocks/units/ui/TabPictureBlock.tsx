import { useEffect, useRef } from 'react'
import { LoadedPictureBlock, OpeningPictureBlock } from '@/components/lego_blocks/units/ui/LoadedPictureBlock'
import { readTabPictureOrch } from '@/services/orchestrators/tabFilesOrch'

// A picture kept in one of a tab's folders, shown by its path: a plant's photo, a receipt.
// It joins the tab's file guard (tabFilesOrch) to the pictures the app already draws.
// Not for a picture the page has by other means (a site, a drawing): OpeningPictureBlock.

/** Three dots of the picture for each of the screen's, for the sharpest screens. */
const DOTS = 3

/** A small copy, so that a list of phone photos does not hold each at its full size. The picture itself where no copy can be made (an SVG). */
async function smallCopy(picture: Blob, size: number): Promise<Blob> {
  try {
    const whole = await createImageBitmap(picture)
    const scale = (size * DOTS) / Math.min(whole.width, whole.height)
    if (scale >= 1) { whole.close(); return picture }
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(whole.width * scale)
    canvas.height = Math.round(whole.height * scale)
    canvas.getContext('2d')?.drawImage(whole, 0, 0, canvas.width, canvas.height)
    whole.close()
    return await new Promise(done => canvas.toBlob(copy => done(copy ?? picture)))
  } catch {
    return picture
  }
}

/**
 * With `size`, a small square to stand by a name. Without it the whole picture, no taller than
 * `maxHeight`, which a click opens over the window. The file is read once for each `path`: a new
 * picture gets a new name, as FileDropBlock gives it.
 */
export function TabPictureBlock({ tab, path, title, size, maxHeight, isStill = false }: {
  tab: string
  /** Vault-relative, inside the tab's folders. */
  path: string
  /** What it shows, in words: its name when it is open, and for who cannot see it. */
  title: string
  size?: number
  maxHeight?: number
  /** The whole picture as wide as its place, and nothing to press: for inside a card that is pressed itself. */
  isStill?: boolean
}) {
  const addresses = useRef<string[]>([])
  const isHere = useRef(false)
  useEffect(() => {
    isHere.current = true
    const kept = addresses.current
    return () => {
      isHere.current = false
      for (const address of kept.splice(0)) URL.revokeObjectURL(address)
    }
  }, [])
  const read = async () => {
    const picture = await readTabPictureOrch(tab, path)
    const address = URL.createObjectURL(size ? await smallCopy(picture, size) : picture)
    if (isHere.current) addresses.current.push(address)
    else URL.revokeObjectURL(address)
    return address
  }
  if (isStill) return <LoadedPictureBlock pictureKey={path} alt={title} read={read} />
  if (!size) return <OpeningPictureBlock pictureKey={path} title={title} alt={title} read={read} maxHeight={maxHeight} />
  return (
    // Not `block`: a phone's table card sets those in a line, and the picture would stand there at its full size
    <span className="inline-block shrink-0 overflow-hidden rounded-lg align-middle" style={{ width: size, height: size }}>
      <LoadedPictureBlock isSmall pictureKey={path} alt={title} read={read} className="block h-full w-full object-cover" />
    </span>
  )
}
