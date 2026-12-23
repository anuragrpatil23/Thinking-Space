// Where rounds are kept: `rounds/` in this computer's copy of the threads repository, which the
// person linked in the app (Settings, Projects). Git must never take them up, so before anything
// is written git itself is asked whether it would leave each file alone.

import { execFile } from 'node:child_process'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { readLinkedFolderGitRemoteBlock } from '../../electron/src/lego_blocks/linkedFolderGitRemoteBlock'
import { readLinkedFoldersBlock } from '../../electron/src/lego_blocks/linkedFoldersBlock'
import { linkedFoldersFileBlock } from '../../src/services/lego_blocks/integrations/drawingCodeReposBlock'
import { THREAD_ROUNDS_FOLDER_BLOCK } from '../../src/services/lego_blocks/units/threadRoundBlock'

const EVERYTHING = '# What sessions showed, kept on this computer only.\n*\n'

/** The linked code folder that is a copy of this repository (`owner/name`), from the app's own list; null when none is. */
export async function threadsCopy(repo: string, file = linkedFoldersFileBlock()): Promise<string | null> {
  for (const folder of await readLinkedFoldersBlock(file)) {
    if (folder.kind !== 'code') continue
    const origin = await readLinkedFolderGitRemoteBlock(folder.path)
    if (origin && `${origin.owner}/${origin.repo}`.toLowerCase() === repo.toLowerCase()) return folder.path
  }
  return null
}

export const roundsIn = (copy: string): string => path.join(copy, THREAD_ROUNDS_FOLDER_BLOCK)

/** Whether git leaves all of these alone: none is tracked already, or behind a link. Whatever repository the caller was in does not count. */
function isIgnored(copy: string, files: string[]): Promise<boolean> {
  // From the copy down: plain letters only, so git writes them back as they were given.
  const names = new Set(files.map(file => path.relative(copy, file)))
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
  return new Promise((resolve) => {
    execFile('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', copy, 'check-ignore', '--', ...names], { timeout: 10_000, env: { ...env, LC_ALL: 'C' } }, (error, stdout) => {
      resolve(!error && stdout.split('\n').filter(name => names.has(name)).length === names.size)
    })
  })
}

export interface RoundsPlace { root: string; mustBeIgnored: (files: string[]) => Promise<void> }

/** The folder, ready to be written in. Throws when git would still take up what is written there. */
export async function roundsPlace(copy: string): Promise<RoundsPlace> {
  const root = roundsIn(copy)
  const mustBeIgnored = async (files: string[]) => {
    if (!await isIgnored(copy, files)) throw new Error('Git would take up what is written in rounds/, so nothing was kept.')
  }
  await fs.mkdir(root, { recursive: true, mode: 0o700 })
  if ((await fs.lstat(root)).isSymbolicLink()) throw new Error('rounds/ leads somewhere else, so nothing was kept.')
  // Only when it has to be: Build watches the folder, and every touch would wake it.
  if (((await fs.stat(root)).mode & 0o777) !== 0o700) await fs.chmod(root, 0o700)
  const probe = [path.join(root, 'log.txt'), path.join(root, '1', 'any.png')]
  if (!await isIgnored(copy, probe)) {
    // At the end, where it counts more than any line before it.
    const file = path.join(root, '.gitignore')
    const before = await fs.readFile(file, 'utf-8').catch(() => '')
    await fs.writeFile(file, `${before}${before && !before.endsWith('\n') ? '\n' : ''}${EVERYTHING}`)
    await mustBeIgnored(probe)
  }
  return { root, mustBeIgnored }
}

/** To the Trash of the person, by macOS's own command. */
export const moveToTrash = (files: string[]): Promise<void> => new Promise((resolve, reject) => {
  execFile('/usr/bin/trash', ['-s', ...files], { timeout: 30_000 }, error => (error ? reject(new Error('Old pictures could not be moved to the Trash.')) : resolve()))
})
