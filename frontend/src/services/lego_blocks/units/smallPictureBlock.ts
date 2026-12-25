/**
 * A copy of a picture at the size it is shown at, so that a list of large ones does not hold each whole.
 * `scaleFor` says how much of its size is enough, from its width and height. The picture itself where that
 * is all of it, or where no copy can be made (an SVG).
 */
export async function smallPictureBlock(picture: Blob, scaleFor: (width: number, height: number) => number): Promise<Blob> {
  try {
    const whole = await createImageBitmap(picture)
    const scale = scaleFor(whole.width, whole.height)
    if (scale >= 1) { whole.close(); return picture }
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(whole.width * scale)
    canvas.height = Math.round(whole.height * scale)
    const pen = canvas.getContext('2d')
    if (pen) pen.imageSmoothingQuality = 'high'
    pen?.drawImage(whole, 0, 0, canvas.width, canvas.height)
    whole.close()
    const copy = await new Promise<Blob | null>(done => canvas.toBlob(done))
    // Without a size it holds nothing, whoever still knows it
    canvas.width = 0
    canvas.height = 0
    return copy ?? picture
  } catch {
    return picture
  }
}
