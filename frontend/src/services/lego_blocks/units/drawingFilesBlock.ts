// What the parts of `thinkspc drawing` share: where a drawing lies on disk, and how its size is written. Node only.

import * as fs from 'node:fs'

/** The kit's copy beside a drawing's source. */
export const DRAWING_KIT_FILE_BLOCK = 'drawing-kit.js'
export const DRAWING_PARTS_FOLDER_BLOCK = '.html-parts'
export const DRAWING_NAME_BLOCK = /^[a-z0-9][a-z0-9-]*$/
export const isFileBlock = (p: string) => { try { return fs.statSync(p).isFile() } catch { return false } }
export const isFolderBlock = (p: string) => { try { return fs.statSync(p).isDirectory() } catch { return false } }
export const fileSizeWordBlock = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`)
/** Every part of a built page, largest first; the ones under a kilobyte together. */
export const drawingPartsLineBlock = (parts: { name: string; bytes: number }[]) => {
  const all = [...parts].sort((a, b) => b.bytes - a.bytes), big = all.filter((p) => p.bytes >= 1024), small = all.filter((p) => p.bytes < 1024)
  return [...big.map((p) => `${p.name} ${fileSizeWordBlock(p.bytes)}`), ...(small.length ? [`${small.length === 1 ? small[0].name : `${small.length} smaller parts`} ${fileSizeWordBlock(small.reduce((a, p) => a + p.bytes, 0))}`] : [])].join(', ')
}

/** A drawing's source: its own folder in `.html-parts`, and the folder of subjects its finished page goes under. */
export interface FoundDrawingBlock { name: string; folder: string; source: string; concepts: string }
