// The code folders the app has linked, read from disk for `thinkspc`: a
// drawing's kit.model finds a model's files where the app would. The list is
// the app's own (linked-folders.json in its data folder), read and never
// written; every read goes through the main process's own readers, so the
// linked-code rules (read only, no path out of the folder, sizes, no binary)
// hold unchanged. Node only.

import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { createHash } from 'node:crypto'
import { codeRepoTargetBlock, parseCodeRepoRefBlock } from '../units/codeRepoRefBlock'
import { readTorchCheckpointBlock, type TorchTensorBlock } from '../units/torchCheckpointBlock'
import { packDrawingWeightsBlock } from '../units/drawingWeightsBlock'
import type { TransformerConfigBlock } from '../units/transformerRunBlock'
import {
  resolveLinkedPathBlock,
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

/**
 * A model's weights for a standalone page: the checkpoint a page names as
 * `<repo>:<path>`, found among the linked code folders, read (never written)
 * through the same path check as every linked read, and packed as 16-bit
 * floats. They go only in a page written outside the vault.
 */
export async function drawingWeightsFromRepoBlock(name: string, ref: string, file = linkedFoldersFileBlock()): Promise<{ bytes: Uint8Array; note: string }> {
  const at = parseCodeRepoRefBlock(ref)
  if (!at) throw new Error(`kit.transformer's weights are named as <repo>:<path inside it>, like Learn-AI:math-world/data/runs/maths-30m/final.pt; "${ref}" is not.`)
  const rows = (await readLinkedFoldersBlock(file).catch(() => [])).map((f) => ({ ...f, available: fs.statSync(f.path, { throwIfNoEntry: false })?.isDirectory() ?? false }))
  const target = codeRepoTargetBlock(at.repo, rows)
  if (target.status !== 'linked') throw new Error(target.status === 'not-linked' ? `${at.repo} is not linked as a code folder in the app (Settings), so its weights cannot be read.` : target.status === 'clash' ? `Two linked folders are named ${at.repo}.` : `${at.repo} cannot be reached right now.`)
  const real = await resolveLinkedPathBlock(target.folder.path, at.path)
  const raw = fs.readFileSync(real)
  const ck = readTorchCheckpointBlock(new Uint8Array(raw)) as { model?: Record<string, TorchTensorBlock>; config?: TransformerConfigBlock }
  if (!ck || typeof ck !== 'object' || !ck.model || !ck.config) throw new Error(`${ref} holds no "model" and "config": kit.transformer reads checkpoints saved as { model: state_dict, config: {...} }.`)
  const sha256 = createHash('sha256').update(raw).digest('hex')
  const bytes = packDrawingWeightsBlock(ck.config, { model: name, source: ref, sha256 }, ck.model)
  return { bytes, note: `the model ${name} from ${ref} (sha256 ${sha256.slice(0, 12)}), ${(raw.length / 1048576).toFixed(0)} MB as 32-bit, carried as 16-bit: ${(bytes.length / 1048576).toFixed(0)} MB` }
}
