// `thinkspc sessions ...` on this computer: its tools put together, and what
// `--help` says. What they do is in sessionsTools.ts.

import { execFile } from 'node:child_process'
import * as os from 'node:os'
import * as path from 'node:path'
import { readSessionDefaultsBlock } from '../../src/services/lego_blocks/integrations/sessionDefaultsBlock'
import type { SessionsToolsBlock } from '../../src/services/lego_blocks/units/sessionsCapabilityBlock'
import { readProjectFolders } from './projectFolders'
import { createSessionsTools as createTools } from './sessionsTools'

/** Never through a shell; rejects with what the program wrote to stderr. */
const runner = (timeout: number, env: Record<string, string> = {}) => (program: string, args: string[], stdin?: string): Promise<string> => new Promise((resolve, reject) => {
  const child = execFile(program, args, { timeout, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, ...env } }, (error, stdout, stderr) => {
    if (error) reject(new Error(error.killed ? 'timed out' : stderr || error.message))
    else resolve(stdout)
  })
  child.stdin?.end(stdin ?? '')
})

export function createSessionsTools(vaultRoot: string): SessionsToolsBlock {
  if (process.platform !== 'darwin') throw new Error('Sessions are opened in iTerm, which only a Mac has.')
  const home = os.homedir()
  // Half a minute: iTerm is slow to answer while many sessions run.
  const run = runner(30_000)
  const git = runner(20_000, { LC_ALL: 'C' })
  return createTools({
    claudeDir: process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'),
    launchDir: path.join(os.tmpdir(), 'thinking-space-session-tabs'),
    profilesDir: path.join(home, 'Library', 'Application Support', 'iTerm2', 'DynamicProfiles'),
    // The wrapper of the repository changes the folder.
    callerDir: process.env.THINKSPC_CALLER_CWD || process.cwd(),
    callerTab: process.env.ITERM_SESSION_ID?.split(':')[1] ?? null,
    // As the settings command does, so that what it set in a trial is what a trial reads.
    defaults: () => readSessionDefaultsBlock(process.env.THINKSPC_HOME ?? home),
    projects: () => readProjectFolders(vaultRoot).map(({ name, names, folders }) => ({ names: [...new Set([name, ...names])], folders })),
    run,
    // Takes no lock a session's own git could trip over, and starts no program the repository names.
    git: (folder, args) => git('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-C', folder, ...args]),
    isAlive: (pid) => { try { process.kill(pid, 0); return true } catch { return false } },
    askToEnd: (pid, signal) => { process.kill(pid, signal) },
  })
}

export const SESSIONS_COMMAND_EXAMPLES: Record<string, string[]> = {
  'sessions.new': ['thinkspc sessions new w-my-project-sidebar ~/code/my-project briefs/sidebar.md', 'thinkspc sessions new w-my-project-sidebar ~/code/my-project briefs/sidebar.md --model opus --compact-at 50'],
  'sessions.type': ['thinkspc sessions type w-my-project-sidebar /compact', 'thinkspc sessions type w-my-project-sidebar "/model sonnet"'],
  'sessions.close': ['thinkspc sessions close w-my-project-sidebar', 'thinkspc sessions close w-one w-two --anyway'],
  'sessions.done': ['thinkspc sessions done'],
  'sessions.restore': ['thinkspc sessions restore', 'thinkspc sessions restore w-one w-two'],
}

type Field = { flag: string; required: boolean; note?: string }
const NAME: Field = { flag: 'name', required: true, note: "the session's name; the flag itself can be left out" }
const COMPACT_AT: Field = { flag: 'compactAt', required: false, note: '--compact-at 50: it compacts itself when its context is this full, in percent; left out, what the setting sessions.compactAt says' }
export const SESSIONS_COMMAND_FIELDS: Record<string, Field[]> = {
  'sessions.new': [
    { ...NAME, note: 'what messages to it are addressed to; begin it with w- for a worker: w-<project>-<job>' },
    { flag: 'folder', required: true, note: 'where it runs, which decides the CLAUDE.md it reads; the flag itself can be left out' },
    { flag: 'brief', required: false, note: 'a file with its work: it reads that and starts; the flag itself can be left out' },
    { flag: 'model', required: false, note: "left out, what `thinkspc settings get sessions.model` says; empty there, Claude Code's own default" },
    { flag: 'window', required: false, note: 'the name of the iTerm window it opens in, or here for the one this is asked from; left out, "<project> workers", which starts in the Dock' },
    COMPACT_AT,
  ],
  'sessions.type': [NAME, { flag: 'text', required: true, note: 'one line, Enter follows by itself; the flag itself can be left out. Refused while the session waits for an answer' }],
  'sessions.close': [{ flag: 'names', required: true, note: 'one or more names, without the flag' }, { flag: 'anyway', required: false, note: 'also when it works, waits for an answer or has files not committed' }],
  'sessions.done': [],
  'sessions.restore': [{ flag: 'names', required: false, note: 'names or ids from the list, without the flag; left out, the list' }, COMPACT_AT],
}
