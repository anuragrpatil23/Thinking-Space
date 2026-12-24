import { copyPictureToClipboardBlock } from '@/services/lego_blocks/units/clipboardBlock'

// A chart that is on the page as a picture of its own: its lines take their
// colours from the app's styles, which a picture elsewhere does not have, so
// each is written on it first.

const KEPT = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'font-size', 'font-weight', 'font-family', 'text-anchor', 'font-variant-numeric', 'letter-spacing']
const EDGE = 24

/** The chart with its title over it, as text that any program can draw. */
export function chartPictureTextBlock(chart: SVGSVGElement, title?: string, subtitle?: string): { text: string; width: number; height: number } {
  const box = chart.getBoundingClientRect()
  const copy = chart.cloneNode(true) as SVGSVGElement
  const [from, to] = [chart, copy].map(one => [...one.querySelectorAll<SVGElement>('*')])
  from.forEach((element, at) => {
    const style = getComputedStyle(element)
    for (const name of KEPT) { const value = style.getPropertyValue(name); if (value) to[at].style.setProperty(name, value) }
    to[at].removeAttribute('class')
  })
  const over = title ? (subtitle ? 58 : 38) : 0
  const own = getComputedStyle(chart)
  const ink = own.getPropertyValue('--science-ink') || 'black'
  const width = Math.ceil(box.width) + 2 * EDGE
  const height = Math.ceil(box.height) + over + 2 * EDGE
  const escaped = (words: string) => words.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const line = (words: string | undefined, y: number, size: number, weight: number, opacity: number) => (words ? `<text x="${width / 2}" y="${y}" text-anchor="middle" fill="${ink.trim()}" fill-opacity="${opacity}" font-family="-apple-system, system-ui, sans-serif" font-size="${size}" font-weight="${weight}">${escaped(words)}</text>` : '')
  copy.setAttribute('x', String(EDGE))
  copy.setAttribute('y', String(EDGE + over))
  copy.setAttribute('overflow', 'visible')
  const ground = (own.getPropertyValue('--science-ground') || 'white').trim()
  const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${ground}"/>${line(title, EDGE + 16, 18, 650, 1)}${line(subtitle, EDGE + 36, 13, 400, 0.65)}${new XMLSerializer().serializeToString(copy)}</svg>`
  return { text, width, height }
}

/** Puts it on the clipboard, three times as fine as on the screen: sharp on a slide. */
export async function copyChartPictureBlock(chart: SVGSVGElement, title?: string, subtitle?: string): Promise<void> {
  const { text, width, height } = chartPictureTextBlock(chart, title, subtitle)
  const picture = new Image()
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text.replace(`width="${width}" height="${height}"`, `width="${width * 3}" height="${height * 3}"`))}`
  await picture.decode()
  await copyPictureToClipboardBlock(picture)
}
