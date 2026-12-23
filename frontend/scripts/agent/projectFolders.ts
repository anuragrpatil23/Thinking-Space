// The person's projects, for the commands that ask which one a name or a folder
// belongs to: from the file Settings keeps.

import * as fs from 'node:fs'
import * as path from 'node:path'
import { normalizeProjectsFileBlock } from '../../src/services/lego_blocks/units/projectBlock'
import { projectRegistryFromProjectsBlock } from '../../src/services/lego_blocks/units/projectRegistryBlock'

/** `names`: every name it goes by, the key first; `name` is the one to show. The folders are those on this computer. */
export interface ProjectFolders { key: string; name: string; names: string[]; folders: string[] }

export function readProjectFolders(vaultRoot: string): ProjectFolders[] {
  let raw: string
  try { raw = fs.readFileSync(path.join(vaultRoot, '.thinking-space', 'projects.json'), 'utf-8') } catch { return [] }
  const projects = normalizeProjectsFileBlock(JSON.parse(raw))?.projects ?? []
  const foldersOf = new Map(projectRegistryFromProjectsBlock(projects, vaultRoot).map(({ project, paths }) => [project, paths]))
  return projects.map(({ key, name, aliases }) => ({ key, name: name || key, names: [key, name, ...aliases].filter(Boolean), folders: foldersOf.get(key) ?? [] }))
}
