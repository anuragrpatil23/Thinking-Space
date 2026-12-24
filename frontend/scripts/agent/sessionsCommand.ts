// `thinkspc sessions ...` on this computer: its tools put together, and what
// `--help` says. What they do is in sessionsTools.ts.

import { execFile } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import type { RunProgramBlock } from '../../electron/src/lego_blocks/claudeSessionRecordsBlock'
import type { SessionsToolResult, SessionsToolsBlock } from '../../src/services/lego_blocks/units/sessionsCapabilityBlock'
import { readProjectFolders } from './projectFolders'
import { makeSessionWorktree } from './sessionWorktree'
import { createSessionsTools as createTools } from './sessionsTools'

/** Never through a shell; rejects with what the program wrote to stderr. */
const runner = (timeout: number, env: Record<string, string> = {}) => (program: string, args: string[], stdin?: string): Promise<string> => new Promise((resolve, reject) => {
  const child = execFile(program, args, { timeout, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, ...env } }, (error, stdout, stderr) => {
    if (error) reject(new Error(error.killed ? 'timed out' : stderr || error.message))
    else resolve(stdout)
  })
  // One that ended without reading what it was given says so by its own answer, not by ending this.
  child.stdin?.on('error', () => undefined)
  child.stdin?.end(stdin)
})

/** `other`: a made-up home, and an iTerm that only writes down what it is asked, for a test. */
export function createSessionsTools(vaultRoot: string, other: { home?: string; env?: Record<string, string | undefined>; run?: RunProgramBlock; pause?: (ms: number) => Promise<void> } = {}): SessionsToolsBlock {
  if (process.platform !== 'darwin') throw new Error('Sessions are opened in iTerm, which only a Mac has.')
  const env = other.env ?? process.env
  const home = other.home ?? os.homedir()
  const runGit = runner(20_000, { LC_ALL: 'C' })
  // Takes no lock a session's own git could trip over, and starts no program the repository names.
  const git = (folder: string, args: string[]) => runGit('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-C', folder, ...args])
  // The wrapper of the repository changes the folder.
  const callerDir = env.THINKSPC_CALLER_CWD || process.cwd()
  const tools = createTools({
    claudeDir: path.join(home, '.claude'),
    launchDir: path.join(os.tmpdir(), 'thinking-space-session-tabs'),
    profilesDir: path.join(home, 'Library', 'Application Support', 'iTerm2', 'DynamicProfiles'),
    // Where the shell script this took the place of kept them, and a hook still writes.
    recordsDir: path.join(home, '.cache', 'kai-sessions'),
    callerDir,
    env,
    projects: () => readProjectFolders(vaultRoot).filter(({ key }) => key),
    // Half a minute: iTerm is slow to answer while many sessions run.
    run: other.run ?? runner(30_000),
    runWithin: ms => other.run ?? runner(ms),
    git,
    isAlive: (pid) => { try { process.kill(pid, 0); return true } catch { return false } },
    askToEnd: (pid, signal) => { process.kill(pid, signal) },
    pause: other.pause,
  })
  const startOne = tools['sessions.new']
  return {
    ...tools,
    async 'sessions.new'({ worktree, ...input }) {
      const given = input.folder ? path.resolve(callerDir, input.folder) : ''
      const isThere = Boolean(given) && existsSync(given) && statSync(given).isDirectory()
      // What is wrong with the rest is said before a folder is made for it.
      if (worktree !== 'true' || !isThere || (input.brief && !existsSync(path.resolve(callerDir, input.brief)))) return startOne(input)
      let made: Awaited<ReturnType<typeof makeSessionWorktree>>
      try { made = await makeSessionWorktree({ folder: given, name: input.name, git }) } catch (error) { return answerOf([], (error as Error).message.trim()) }
      const started = await startOne({ ...input, folder: made.folder })
      const before = answerOf(made.said, started.exitCode === 0 ? null : `the session did not start, and its folder stays: thinkspc sessions new ${input.name} ${made.folder}`)
      return { report: `${before.report}\n${started.report}`, lines: [...before.lines, ...started.lines], exitCode: started.exitCode }
    },
  }
}

function answerOf(said: string[], wrong: string | null): SessionsToolResult {
  const lines = [...said.map(text => ({ text, isError: false })), ...(wrong ? [{ text: wrong, isError: true }] : [])]
  return { report: lines.map(({ text }) => text).join('\n'), lines, exitCode: wrong ? 1 : 0 }
}

export const SESSIONS_COMMAND_EXAMPLES: Record<string, string[]> = {
  'sessions.new': ['SPAWNED_BY=my-session thinkspc sessions new w-my-project-sidebar ~/code/my-project briefs/sidebar.md', 'thinkspc sessions new w-my-project-sidebar ~/code/my-project briefs/sidebar.md --worktree', 'thinkspc sessions new w-my-project-sidebar ~/code/my-project briefs/sidebar.md --model claude-opus-5-6'],
  'sessions.compact': ['thinkspc sessions compact w-my-project-sidebar'],
  'sessions.type': ['thinkspc sessions type w-my-project-sidebar "/model claude-sonnet-5-6"'],
  'sessions.close': ['thinkspc sessions close w-my-project-sidebar', 'thinkspc sessions close w-one w-two --anyway'],
  'sessions.done': ['thinkspc sessions done'],
  'sessions.restore': ['thinkspc sessions restore', 'thinkspc sessions restore 10'],
}

type Field = { flag: string; required: boolean; note?: string }
const NAME: Field = { flag: 'name', required: true, note: "the session's name, which is its tab's title; the flag itself can be left out" }
export const SESSIONS_COMMAND_FIELDS: Record<string, Field[]> = {
  'sessions.new': [
    { ...NAME, note: 'what messages to it are addressed to; a worker is called w-<project>-<job>. Say who starts it with SPAWNED_BY=<your session name> before the command: the first line it reads names you' },
    { flag: 'folder', required: true, note: 'where it runs, which decides the CLAUDE.md it reads; the flag itself can be left out' },
    { flag: 'brief', required: false, note: 'a file with its work; the flag itself can be left out' },
    { flag: 'worktree', required: false, note: 'a word alone: the session gets a copy of the project of its own, on a branch of its name, which starts from what <folder> has checked out. For when another session changes the same project meanwhile. Without it the session works in <folder> itself' },
    { flag: 'model', required: false, note: 'the one the person named; without it WORKER_MODEL, else claude-opus-5-6. It compacts at 50% of its context and runs in auto mode. It opens in the workers window of its project, which starts in the Dock; WORKER_WINDOW=<name> picks another, WORKER_WINDOW=here the one this is asked from' },
  ],
  'sessions.compact': [NAME],
  'sessions.type': [NAME, { flag: 'text', required: false, note: 'one word or words in quotes; Enter follows by itself' }],
  'sessions.close': [{ flag: 'names', required: true, note: 'one or more names, without the flag' }, { flag: 'anyway', required: false, note: 'also when it works, waits for an answer or has files not committed' }],
  'sessions.done': [],
  'sessions.restore': [{ flag: 'minutes', required: false, note: 'only what was cut off in the last so many minutes; a day when left out' }],
}
