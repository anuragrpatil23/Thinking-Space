// `thinkspc sessions new ... --worktree`: a folder of its own for a new session, so that two sessions never
// change the same files. A git worktree on a branch of the session's name, which starts from what the given
// folder has checked out. A plain `git worktree add` leaves out what git ignores, so two things are added:
//   - a repository inside this one (somebody's private part of the project) gets a worktree too, in the same place
//   - `node_modules` is a link to the one that is there, never a second copy
// It only adds, and takes away nothing but what it made itself when a step fails.
// How workers are run: docs/workflows/run-parallel-workers.md.

import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { claudeSessionRepositoriesBlock, type RunGitBlock } from '../../electron/src/lego_blocks/claudeSessionLeftoversBlock'

const PACKAGES = 'node_modules'

export interface SessionWorktree {
  /** Where the session runs: in the new copy, at the place the given folder has in the repository. */
  folder: string
  /** What was done, a line each. */
  said: string[]
}

export async function makeSessionWorktree({ folder, name, git }: { folder: string; name: string; git: RunGitBlock }): Promise<SessionWorktree> {
  if (!/^\w[\w.-]*$/.test(name) || name.includes('..')) throw new Error(`${name} cannot be the name of a folder and a branch: letters, digits, - and _ only`)
  const ask = async (at: string, ...args: string[]) => (await git(at, args)).trim()
  const [top, ...inside] = await claudeSessionRepositoriesBlock(folder, git).catch(() => { throw new Error(`no git repository in ${folder}, so no worktree of it; without --worktree the session works in the folder itself`) })
  const store = await ask(top, 'rev-parse', '--path-format=absolute', '--git-common-dir')
  // The first one listed is the main checkout; every worktree lies in there, whichever it was asked from.
  const main = (await git(top, ['worktree', 'list', '--porcelain'])).split('\n')[0].replace(/^worktree /, '')
  const tree = path.join(main, '.claude', 'worktrees', name)

  const packages = (await git(top, ['ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z'])).split('\0')
    .map(at => at.replace(/\/$/, '')).filter(at => path.basename(at) === PACKAGES && !at.startsWith('.claude/'))
  const repositories = await Promise.all([top, ...inside].map(async (each) => {
    const at = path.relative(top, each)
    const from = path.join(top, at)
    return { at, from, to: path.join(tree, at), unsaved: (await git(from, ['status', '--porcelain'])).split('\n').filter(Boolean).length }
  }))
  if (await fs.lstat(tree).catch(() => null)) throw new Error(`already there: ${tree}`)
  for (const { from } of repositories) {
    if (await ask(from, 'branch', '--list', name)) throw new Error(`a branch ${name} is already in ${from}; take another name`)
  }

  const said: string[] = []
  const made: typeof repositories = []
  try {
    for (const each of repositories) {
      const start = await ask(each.from, 'rev-parse', '--short', 'HEAD')
      const branch = await ask(each.from, 'rev-parse', '--abbrev-ref', 'HEAD')
      made.push(each)
      await git(each.from, ['worktree', 'add', '-q', '-b', name, each.to, 'HEAD'])
      said.push(each.at ? `  with ${each.at}, from ${branch} at ${start}` : `made ${tree} on branch ${name}, from ${branch} at ${start}`)
      if (each.unsaved > 0) said.push(`  not in it: ${each.unsaved} ${each.unsaved === 1 ? 'file' : 'files'} not committed in ${each.from}`)
    }
    for (const at of packages) {
      const link = path.join(tree, at)
      if (await fs.lstat(link).catch(() => null)) continue
      await fs.mkdir(path.dirname(link), { recursive: true })
      await fs.symlink(await fs.realpath(path.join(top, at)), link)
    }
    if (packages.length > 0) said.push(`  ${PACKAGES} is a link, shared with ${main}: install nothing in it`)
    // `node_modules/` in a .gitignore does not mean a link; both would stand as files not committed.
    await ignore(git, store, main, `.claude/worktrees/${name}`, '.claude/worktrees/')
    for (const at of packages) await ignore(git, store, tree, at, at)
  } catch (error) {
    for (const { from, to } of made.reverse()) {
      // Half made or not at all: git says so, and there is nothing to take away.
      const isThere = await git(from, ['worktree', 'remove', '--force', to]).then(() => true, () => false)
      if (isThere) await git(from, ['branch', '-D', name]).catch(() => undefined)
    }
    throw error
  }
  const place = path.join(tree, path.relative(top, await fs.realpath(folder)))
  return { folder: (await fs.stat(place).catch(() => null))?.isDirectory() ? place : tree, said }
}

/** In this computer's own list, not in the project's .gitignore, which others share. */
async function ignore(git: RunGitBlock, store: string, at: string, asked: string, wanted: string): Promise<void> {
  if (await git(at, ['check-ignore', '-q', asked]).then(() => true, () => false)) return
  const file = path.join(store, 'info', 'exclude')
  const before = await fs.readFile(file, 'utf-8').catch(() => '')
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.appendFile(file, `${before && !before.endsWith('\n') ? '\n' : ''}/${wanted}\n`)
}
