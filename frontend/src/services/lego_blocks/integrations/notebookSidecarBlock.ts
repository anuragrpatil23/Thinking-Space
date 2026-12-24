import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'

// `.notebook.yaml` in a folder: the order of its files, for the kinds that cannot hold a
// sort_order of their own too.
//
//   order:
//     - file1.png
//     - notes.md

const SIDECAR_FILENAME = '.notebook.yaml'
const ITEM = /^\s+-\s+(.+?)\s*$/

function sidecarPath(folderPath: string): string {
  return folderPath ? `${folderPath}/${SIDECAR_FILENAME}` : SIDECAR_FILENAME
}

/** The file around the names, so a write changes the names and nothing else in it. */
function splitSidecar(text: string): { before: string[]; names: string[]; after: string[] } {
  const lines = text.split(/\r?\n/)
  const at = lines.findIndex(line => line.trim() === 'order:')
  if (at === -1) return { before: lines, names: [], after: [] }
  let end = at + 1
  while (end < lines.length && ITEM.test(lines[end])) end += 1
  return { before: lines.slice(0, at), names: lines.slice(at + 1, end).map(line => ITEM.exec(line)![1]), after: lines.slice(end) }
}

/** `given` in its new order; a name only `saved` has keeps its place (a search shows part of a folder). */
function mergeOrder(saved: string[], given: string[]): string[] {
  const moved = new Set(given)
  const next = [...given]
  return [...saved.flatMap(name => (moved.has(name) ? next.splice(0, 1) : [name])), ...next]
}

/** Saves a new order of these files and gives the whole order of the folder. Throws, and writes nothing, when the file is there and cannot be read. */
export async function writeNotebookSidecarBlock(folderPath: string, orderedPaths: string[]): Promise<string[]> {
  const fs = getVaultFS()
  const path = sidecarPath(folderPath)
  const old = await readIfThereBlock(fs, path)
  const { before, names, after } = splitSidecar(old ?? '')
  if (before.some(line => /^order\s*:/.test(line))) throw new Error(`${path} holds an order this version of the app does not understand, so nothing was changed.`)
  const prefix = folderPath ? `${folderPath}/` : ''
  const order = mergeOrder(names, orderedPaths.map(p => (p.startsWith(prefix) ? p.slice(prefix.length) : p)))
  while (before.length > 0 && !before[before.length - 1].trim()) before.pop()
  await fs.write(path, [...before, 'order:', ...order.map(name => `  - ${name}`), ...(after.length > 0 ? after : [''])].join('\n'), { expected: old })
  return order
}

/** The saved order, or null when there is none or it cannot be read: only for showing. */
export async function readNotebookSidecarBlock(folderPath: string): Promise<string[] | null> {
  const fs = getVaultFS()
  const path = sidecarPath(folderPath)
  try {
    if (!await fs.exists(path)) return null
    const { names } = splitSidecar(await fs.read(path))
    return names.length > 0 ? names : null
  } catch {
    return null
  }
}
