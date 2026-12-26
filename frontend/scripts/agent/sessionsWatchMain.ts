// What launchd runs every minute for "Bring stopped sessions back": one look, then it ends (sessionsWatch.ts).
// Bundled apart from `thinkspc` (scripts/bundle-cli.mjs), because it starts 1,440 times a day.

import { execFile } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { createSessionsTools } from './sessionsCommand'
import { createSessionsWatch } from './sessionsWatch'

const home = os.homedir()
const recordsDir = path.join(home, '.cache', 'kai-sessions')
const run = (program: string, args: string[]) => new Promise<string>((resolve, reject) => {
  execFile(program, args, { timeout: 30_000, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => { if (error) reject(new Error(stderr || error.message)); else resolve(stdout) })
})
const stamp = () => { const at = new Date(); return `${at.getFullYear()}-${[at.getMonth() + 1, at.getDate()].map(part => String(part).padStart(2, '0')).join('-')} ${at.toTimeString().slice(0, 8)}` }
const vaultRoot = (): string => {
  try { return String((JSON.parse(fs.readFileSync(path.join(home, '.thinking-space', 'config.json'), 'utf8')) as { vaultRoot?: string }).vaultRoot ?? home) } catch { return home }
}

createSessionsWatch({
  claudeDir: path.join(home, '.claude'),
  noteFile: path.join(home, '.thinking-space', 'this-mac', 'sessions.json'),
  recordsDir,
  run,
  restore: minutes => createSessionsTools(vaultRoot())['sessions.restore']({ minutes }),
  hasIterm: () => ['/Applications/iTerm.app', path.join(home, 'Applications/iTerm.app')].some(place => fs.existsSync(place)),
  log: words => { console.log(`${stamp()} ${words}`) },
})().catch((error: unknown) => {
  console.log(`${stamp()} error: ${String(error)}`)
  process.exitCode = 1
})
