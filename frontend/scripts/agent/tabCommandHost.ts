// What a tab's commands are given (`TabCommandHostBlock`), on this computer.

import { readLinkedFolderGitRemoteBlock } from '../../electron/src/lego_blocks/linkedFolderGitRemoteBlock'
import { readLinkedFoldersBlock } from '../../electron/src/lego_blocks/linkedFoldersBlock'
import { linkedFoldersFileBlock } from '../../src/services/lego_blocks/integrations/drawingCodeReposBlock'
import type { TabCommandHostBlock } from '../../src/services/lego_blocks/units/tabCommandBlock'
import { fileTopicOrch, lineNamedOrch, sectionOfTopicOrch } from '../../src/services/orchestrators/sessionFilingOrch'
import { readProjectFolders } from './projectFolders'

/** The linked code folder that is a copy of this repository, from the app's own list. */
export async function codeFolderOf(repo: string, file = linkedFoldersFileBlock()): Promise<string | null> {
  for (const folder of await readLinkedFoldersBlock(file)) {
    if (folder.kind !== 'code') continue
    const origin = await readLinkedFolderGitRemoteBlock(folder.path)
    if (origin && `${origin.owner}/${origin.repo}`.toLowerCase() === repo.toLowerCase()) return folder.path
  }
  return null
}

export const createTabCommandHost = (vaultRoot: string): TabCommandHostBlock => ({
  vaultRoot,
  // The wrapper of the repository changes folder before it starts this.
  callerFolder: process.env.THINKSPC_CALLER_CWD || process.cwd(),
  projects: () => readProjectFolders(vaultRoot),
  codeFolderOf: repo => codeFolderOf(repo),
  soFar: { mustBeLine: lineNamedOrch, fileTopic: fileTopicOrch, sectionOf: sectionOfTopicOrch },
})
