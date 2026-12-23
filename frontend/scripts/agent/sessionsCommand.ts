// `thinkspc sessions ...` on this computer: its tools put together, and what
// `--help` says. What they do is in sessionsTools.ts.

import { execFile } from 'node:child_process'
import * as os from 'node:os'
import * as path from 'node:path'
import type { RunProgramBlock } from '../../electron/src/lego_blocks/claudeSessionRecordsBlock'
import type { SessionsToolsBlock } from '../../src/services/lego_blocks/units/sessionsCapabilityBlock'
import { readProjectFolders } from './projectFolders'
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
  const git = runner(20_000, { LC_ALL: 'C' })
  return createTools({
    claudeDir: path.join(home, '.claude'),
    launchDir: path.join(os.tmpdir(), 'thinking-space-session-tabs'),
    profilesDir: path.join(home, 'Library', 'Application Support', 'iTerm2', 'DynamicProfiles'),
    // Where the shell script this took the place of kept them, and a hook still writes.
    recordsDir: path.join(home, '.cache', 'kai-sessions'),
    // The wrapper of the repository changes the folder.
    callerDir: env.THINKSPC_CALLER_CWD || process.cwd(),
    env,
    projects: () => readProjectFolders(vaultRoot).filter(({ key }) => key),
    // Half a minute: iTerm is slow to answer while many sessions run.
    run: other.run ?? runner(30_000),
    runWithin: ms => other.run ?? runner(ms),
    // Takes no lock a session's own git could trip over, and starts no program the repository names.
    git: (folder, args) => git('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-C', folder, ...args]),
    isAlive: (pid) => { try { process.kill(pid, 0); return true } catch { return false } },
    askToEnd: (pid, signal) => { process.kill(pid, signal) },
    pause: other.pause,
  })
}

export const SESSIONS_COMMAND_EXAMPLES: Record<string, string[]> = {
  'sessions.new': ['SPAWNED_BY=my-session thinkspc sessions new w-my-project-sidebar ~/code/my-project briefs/sidebar.md', 'thinkspc sessions new w-my-project-sidebar ~/code/my-project briefs/sidebar.md --model claude-opus-5-6'],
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
    { flag: 'model', required: false, note: 'the one the person named; without it WORKER_MODEL, else claude-opus-5-6. It compacts at 50% of its context and runs in auto mode. It opens in the workers window of its project, which starts in the Dock; WORKER_WINDOW=<name> picks another, WORKER_WINDOW=here the one this is asked from' },
  ],
  'sessions.compact': [NAME],
  'sessions.type': [NAME, { flag: 'text', required: false, note: 'one word or words in quotes; Enter follows by itself' }],
  'sessions.close': [{ flag: 'names', required: true, note: 'one or more names, without the flag' }, { flag: 'anyway', required: false, note: 'also when it works, waits for an answer or has files not committed' }],
  'sessions.done': [],
  'sessions.restore': [{ flag: 'minutes', required: false, note: 'only what was cut off in the last so many minutes; a day when left out' }],
}
