import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { build } from 'esbuild'
import { expect, it } from 'vitest'

// The app itself cannot be run here: a program that asks as it does, and ends in the middle.
const PROGRAM = `
import * as fs from 'fs'
import { invokeClaudeCliChatBlock } from '../electron/src/lego_blocks/claudeCliBlock'
void invokeClaudeCliChatBlock('one', { userPrompt: 'Sum up', timeoutMs: 60000 })
setInterval(() => { if (fs.existsSync(process.env.PID_FILE)) process.exit(0) }, 20)`

it('a question still open when the app quits is ended with it', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'claude-quit-'))
  const program = path.join(home, 'app.mjs')
  const claude = path.join(home, 'claude.sh')
  const pidFile = path.join(home, 'pid')
  await fs.writeFile(claude, '#!/bin/sh\necho $$ > "$PID_FILE.part" && mv "$PID_FILE.part" "$PID_FILE"\nexec sleep 20\n', { mode: 0o755 })
  const standIns = { childProcessCwdBlock: `export const resolveChildCwdBlock = () => ${JSON.stringify(home)}`, claudeUsageCommandBlock: `export const resolveClaudeCodeBinaryBlock = () => ${JSON.stringify(claude)}` }
  await build({
    stdin: { contents: PROGRAM, resolveDir: __dirname, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: program,
    plugins: [{ name: 'stand-ins', setup(on) {
      on.onResolve({ filter: /(childProcessCwdBlock|claudeUsageCommandBlock)$/ }, ({ path: asked }) => ({ path: path.basename(asked), namespace: 'stand-in' }))
      on.onLoad({ filter: /.*/, namespace: 'stand-in' }, ({ path: name }) => ({ contents: standIns[name as keyof typeof standIns] }))
    } }],
  })
  await new Promise<void>((resolve, reject) => {
    const app = execFile(process.execPath, [program], { env: { ...process.env, HOME: home, PID_FILE: pidFile } }, error => (error && app.exitCode !== 0 ? reject(error) : undefined))
    app.once('exit', () => resolve())
  })
  const pid = Number(await fs.readFile(pidFile, 'utf-8'))
  const isRunning = () => { try { process.kill(pid, 0); return true } catch { return false } }
  for (let tries = 0; tries < 50 && isRunning(); tries += 1) await new Promise(resolve => setTimeout(resolve, 20))
  const isLeft = isRunning()
  if (isLeft) process.kill(pid)
  await fs.rm(home, { recursive: true })
  expect(isLeft).toBe(false)
}, 20_000)
