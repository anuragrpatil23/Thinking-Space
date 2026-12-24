/* global Image, OffscreenCanvas -- used inside page.evaluate, which runs in the browser */
// `npm run look -- sheet DIR`: every picture in DIR and the folders in it on one. An AI pays for a picture by its
// size: twelve pages one by one cost it some 30,000 tokens, on one sheet 4,000. Open one large when it looks wrong.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { chromium } from 'playwright-core'

const WIDE = 1560
const GAP = 14
const LINE = 18

/** Where each picture stands: rows filled from the left, each at most `cell` wide. */
export function sheetPlaces(sizes, wide = WIDE) {
  const cell = Math.floor((wide - 2 * GAP) / 3)
  let [x, y, tall] = [0, 0, 0]
  const places = sizes.map(({ width, height }) => {
    // A phone's picture is narrow already: small enough to stand five in a row.
    const w = Math.round(Math.min(width < 600 ? 300 : cell, width))
    const h = Math.round((height * w) / width)
    if (x > 0 && x + w > wide) { x = 0; y += tall + LINE + GAP; tall = 0 }
    const place = { x, y, w, h }
    x += w + GAP
    tall = Math.max(tall, h)
    return place
  })
  return { places, width: wide, height: y + tall + LINE }
}

export async function sheet(dir) {
  const files = readdirSync(dir, { recursive: true }).map(String).filter((name) => name.endsWith('.png') && !/(^|[\\/])sheet\.png$|\.diff\.png$/.test(name)).sort()
  if (files.length === 0) throw new Error(`No pictures in ${dir}`)
  const sizes = files.map((name) => { const bytes = readFileSync(join(dir, name)); return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) } })
  const plan = sheetPlaces(sizes)
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const page = await browser.newPage()
    const png = await page.evaluate(async ({ plan, pictures, line }) => {
      const canvas = new OffscreenCanvas(plan.width, plan.height)
      const draw = canvas.getContext('2d')
      draw.fillStyle = '#d4d4d8'
      draw.fillRect(0, 0, plan.width, plan.height)
      draw.imageSmoothingQuality = 'high'
      for (const [at, { name, src }] of pictures.entries()) {
        const picture = new Image()
        picture.src = src
        await picture.decode()
        const { x, y, w, h } = plan.places[at]
        draw.fillStyle = '#18181b'
        draw.font = '12px system-ui'
        draw.fillText(name, x + 2, y + line - 5, w)
        draw.drawImage(picture, x, y + line, w, h)
      }
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
      let text = ''
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      return btoa(text)
    }, { plan, line: LINE, pictures: files.map((name) => ({ name: relative('.', name).split(sep).join(' / ').replace(/\.png$/, ''), src: `data:image/png;base64,${readFileSync(join(dir, name)).toString('base64')}` })) })
    const out = join(dir, 'sheet.png')
    writeFileSync(out, Buffer.from(png, 'base64'))
    console.log(`${files.length} pictures on one: ${out}`)
  } finally { await browser.close() }
}
