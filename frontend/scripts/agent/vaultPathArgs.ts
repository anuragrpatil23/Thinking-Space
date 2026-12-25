// A path the caller gives from the top of the disk, as an agent has it from its other tools. The vault's paths
// begin at the vault: taken as one of those, a note that is there was "not there", and a new one was written
// into folders called after the disk's.

import * as fs from 'node:fs'
import * as path from 'node:path'

const PATH_FIELDS = ['path', 'filePath', 'folder_path', 'folderPath', 'domain_root', 'inputPath', 'output_folder', 'base_folder', 'projectRoot', 'changed_paths', 'derived_from']

const real = (folder: string): string => { try { return fs.realpathSync(folder) } catch { return path.resolve(folder) } }

function fromVault(vaultRoot: string, given: string): string {
  if (!path.isAbsolute(given)) return given
  for (const root of [path.resolve(vaultRoot), real(vaultRoot)]) {
    const inside = path.relative(root, given)
    if (inside !== '..' && !inside.startsWith(`..${path.sep}`) && !path.isAbsolute(inside)) return inside.split(path.sep).join('/')
  }
  const folder = path.dirname(path.resolve(given))
  // `/notes/plan.md` is the vault's own notes folder, as some write it, unless the disk has such a folder
  if (folder === path.parse(folder).root || !fs.existsSync(folder)) return given
  throw new Error(`${given} is not in the vault, which is ${vaultRoot}. Nothing was done.`)
}

/** Changes the paths in `input` to the vault's own. */
export function pathsFromVault(vaultRoot: string, input: Record<string, unknown>): void {
  for (const field of PATH_FIELDS) {
    const value = input[field]
    if (typeof value === 'string') input[field] = fromVault(vaultRoot, value)
    else if (Array.isArray(value)) input[field] = value.map(one => (typeof one === 'string' ? fromVault(vaultRoot, one) : one))
  }
}
