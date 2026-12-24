// `thinkspc drawing adopt`: a finished page with no source becomes one, letter for letter, if everything it loads can be packed.

import * as fs from 'node:fs'
import * as path from 'node:path'
import { atomicWriteFileSyncBlock } from '../../../../electron/src/lego_blocks/atomicWriteBlock'
import { drawingRecoverScriptsBlock, drawingRuntimeAddressesBlock } from '../units/drawingAdoptBlock'
import type { DrawingToolResult } from '../units/drawingCapabilityBlock'
import { DRAWING_KIT_FILE_BLOCK, DRAWING_NAME_BLOCK, DRAWING_PARTS_FOLDER_BLOCK, drawingPartsLineBlock, fileSizeWordBlock, isFileBlock } from '../units/drawingFilesBlock'
import { packDrawingBlock } from '../units/drawingPackBlock'
import { readPackageFileBlock } from './npmPackageCacheBlock'

/** Pack without writing anything, reading files from `folder` and nothing above `within`. */
const dryPack = (html: string, folder: string, within: string, read?: string[]) => packDrawingBlock({
  html,
  readLocal: async (rel) => {
    const p = path.resolve(folder, rel)
    if (p !== within && !p.startsWith(within + path.sep)) return null
    if (!isFileBlock(p)) return null
    read?.push(path.relative(folder, p))
    return new Uint8Array(fs.readFileSync(p))
  },
  readPackage: readPackageFileBlock,
})
const isAddress = (s: string) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(s)
const fonts = (s: string) => /fonts\.(googleapis|gstatic)\.com/.test(s)

/** Make a finished page the source of a drawing, or put back what a source has lost; refuses, with why, before anything is written. */
export async function adoptDrawingBlock(page: string): Promise<DrawingToolResult> {
  const name = path.basename(page).replace(/\.html?$/i, ''), subject = path.dirname(page), concepts = path.dirname(subject)
  const refuse = (why: string[]): never => { throw new Error([`${page} was not adopted, and nothing was changed:`, ...why.map((w) => `- ${w}`)].join('\n')) }
  if (page.split(path.sep).includes(DRAWING_PARTS_FOLDER_BLOCK)) refuse(['it is inside a .html-parts folder, so it is a source already'])
  if (!DRAWING_NAME_BLOCK.test(name)) refuse([`a drawing is named in lowercase words joined by hyphens, and this page is ${path.basename(page)}`])
  const folder = path.join(concepts, DRAWING_PARTS_FOLDER_BLOCK, name), source = path.join(folder, `${name}.html`)
  const finished = fs.readFileSync(page, 'utf8')
  const next = `Next: thinkspc drawing check ${name} (it builds a copy and opens it with no network), then thinkspc drawing build ${name}, which writes the packed page over ${page}.`

  // ---- a source there already: it builds, or it lost files the finished page still holds
  if (isFileBlock(source)) {
    const html = fs.readFileSync(source, 'utf8')
    const got = await dryPack(html, folder, path.dirname(folder)).catch((e: Error) => refuse([e.message]))
    const lost = got.outside.filter((a) => !isAddress(a) && a !== DRAWING_KIT_FILE_BLOCK && a !== 'a module named while the page runs')
    const away = got.outside.filter((a) => isAddress(a) && !fonts(a))
    if (!lost.length) return { path: source, report: [`${name} has its source already, at ${source}, and it builds as it is. Nothing was changed.`, ...away.map((a) => `- it still loads ${a} from the network`), next].join('\n') }
    let back: Map<string, string>
    try { back = drawingRecoverScriptsBlock(html, finished) } catch (e) { return refuse([`its source names ${lost.join(', ')}, which are not beside it`, (e as Error).message]) }
    const missing = lost.filter((f) => !back.has(f) || path.resolve(folder, f).startsWith(folder + path.sep) === false)
    if (missing.length) refuse([`its source names ${missing.join(', ')}, and neither its folder nor the finished page holds a copy`])
    for (const f of lost) atomicWriteFileSyncBlock(path.resolve(folder, f), back.get(f)!)
    return { path: source, report: [`${name} has its source at ${source}, which names ${lost.join(', ')} without holding ${lost.length > 1 ? 'them' : 'it'}.`,
      `Put back from the finished page, as build had packed ${lost.length > 1 ? 'them' : 'it'}: ${lost.map((f) => path.join(folder, f)).join(', ')}`, next].join('\n') }
  }

  // ---- no source: the finished page becomes it, if everything it loads can be packed
  if (fs.existsSync(folder)) refuse([`${folder} is there without ${name}.html in it; move it aside first`])
  const read: string[] = []
  const got = await dryPack(finished, subject, subject, read).catch((e: Error) => refuse([e.message]))
  const why = got.outside.filter((a) => !fonts(a)).map((a) => (a === 'a module named while the page runs' ? 'it imports a module by a name it works out while it runs'
    : isAddress(a) ? `it loads ${a}, which is not an npm address with a whole version (like https://unpkg.com/three@0.160.0/...), so which file it is cannot be told` : `it names ${a}, and there is no such file beside it`))
  for (const a of drawingRuntimeAddressesBlock(finished)) why.push(`its code names ${a}, which it may fetch while it runs; build cannot pack that`)
  if (why.length) refuse(why)
  const copied = [...new Set(read)].filter((f) => f !== path.basename(page))
  // The page last: a source that is there is trusted, and built over the finished page
  for (const f of copied) atomicWriteFileSyncBlock(path.join(folder, f), fs.readFileSync(path.join(subject, f)))
  atomicWriteFileSyncBlock(source, fs.readFileSync(page))
  const beside = fs.readdirSync(concepts, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && isFileBlock(path.join(concepts, e.name, `${name}.html`)))
  return { path: source, report: [
    `Adopted ${page}`,
    `Its source is ${source}: the page as it was, letter for letter.`,
    got.packages.length ? `It loads ${got.packages.join(', ')}, at the version${got.packages.length > 1 ? 's' : ''} it names; build packs ${got.packages.length > 1 ? 'them' : 'it'} inside, so the built page opens with no network.` : 'It loads nothing from the network.',
    ...(copied.length ? [`Files beside it that it uses, copied in: ${copied.join(', ')}`] : []),
    ...(got.outside.some(fonts) ? ['It links Google Fonts, which stay outside: with no network it uses the next font in its list.'] : []),
    `Built now, it would be ${fileSizeWordBlock(Buffer.byteLength(got.html))}: ${drawingPartsLineBlock(got.parts)}`,
    ...(beside.length > 1 ? [`Other folders beside ${path.basename(subject)} hold a ${name}.html too, so build it with --to "${subject}".`] : []),
    next].join('\n') }
}
