// The code folders the app has linked, read from disk for `thinkspc`: a
// drawing's kit.model finds a model's files where the app would. The list is
// the app's own (linked-folders.json in its data folder), read and never
// written; every read goes through the main process's own readers, so the
// linked-code rules (read only, no path out of the folder, sizes, no binary)
// hold unchanged. Node only.

import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import {
  describeLinkedCodeBlock, readLinkedCodeDataBlock, readLinkedCodeTextBlock, readLinkedDocumentBytesBlock, readLinkedFoldersBlock,
} from '../../../../electron/src/lego_blocks/linkedFoldersBlock'
import type { DiagramCodeReposBlock } from '@/services/orchestrators/diagramDataSourceOrch'

/** Where the app keeps its list of linked folders; THINKSPC_LINKED_FOLDERS names another file. */
export function linkedFoldersFileBlock(): string {
  if (process.env.THINKSPC_LINKED_FOLDERS) return process.env.THINKSPC_LINKED_FOLDERS
  const data = process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support')
    : process.platform === 'win32' ? (process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'))
      : (process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), '.config'))
  return path.join(data, 'thinking-space', 'linked-folders.json')
}

export function createDiskCodeReposBlock(file = linkedFoldersFileBlock()): DiagramCodeReposBlock {
  const folders = () => readLinkedFoldersBlock(file).catch(() => [])
  const root = async (id: string) => {
    const folder = (await folders()).find((f) => f.id === id && f.kind === 'code')
    if (!folder) throw new Error('That linked folder is no longer set up.')
    return folder.path
  }
  return {
    list: async () => Promise.all((await folders()).map(async (f) => ({ ...f, available: fs.statSync(f.path, { throwIfNoEntry: false })?.isDirectory() ?? false }))),
    readText: async (id, p) => readLinkedCodeTextBlock(await root(id), p),
    readData: async (id, p) => readLinkedCodeDataBlock(await root(id), p),
    readImage: async (id, p) => readLinkedDocumentBytesBlock(await root(id), p),
    describe: async (id, p) => describeLinkedCodeBlock(await root(id), p),
  }
}
