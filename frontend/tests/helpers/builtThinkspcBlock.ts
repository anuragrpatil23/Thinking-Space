// `thinkspc` as it is installed: a runner built from this checkout's code, a home and a vault of its own.

import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export interface ThinkspcAnswer {
  code: number
  stdout: string
  stderr: string
  /** What was printed, when it is JSON. */
  json: any
}

const run = (file: string, args: string[], env: NodeJS.ProcessEnv, stdin?: string): Promise<ThinkspcAnswer> => new Promise(resolve => {
  const child = execFile(file, args, { env, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
    let json: unknown
    try { json = JSON.parse(stdout) } catch { json = undefined }
    resolve({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr, json })
  })
  child.stdin?.end(stdin)
})

export async function buildThinkspc() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'thinkspc-answers-'))
  const runner = path.join(root, 'thinkspc-runner.mjs')
  const built = await run(process.execPath, [path.resolve('scripts/bundle-cli.mjs'), '--out', runner], process.env)
  if (built.code !== 0) throw new Error(built.stderr)
  let made = 0
  return {
    remove: () => fs.rm(root, { recursive: true, force: true }),
    /** A vault with these files, and what `thinkspc` answers there. */
    async vault(files: Record<string, string>) {
      const own = path.join(root, `v${made += 1}`)
      const folder = path.join(own, 'My vault')
      const put = async (file: string, text: string) => {
        await fs.mkdir(path.dirname(path.join(folder, file)), { recursive: true })
        await fs.writeFile(path.join(folder, file), text)
      }
      await fs.mkdir(folder, { recursive: true })
      for (const [file, text] of Object.entries(files)) await put(file, text)
      const env = { PATH: process.env.PATH, HOME: path.join(own, 'home'), THINKSPC_HOME: path.join(own, 'home'), LTM_CAPABILITY_RUNNER_CLI: '1', LTM_AGENT_CAPABILITIES_ENABLED: '1' }
      await fs.mkdir(env.HOME, { recursive: true })
      return {
        folder,
        put,
        read: (file: string) => fs.readFile(path.join(folder, file), 'utf-8'),
        ask: (args: string[], { stdin, vaultRoot = folder }: { stdin?: string; vaultRoot?: string } = {}) =>
          run(process.execPath, [runner, ...args], { ...env, THINKSPC_VAULT_ROOT: vaultRoot }, stdin),
      }
    },
  }
}

/** A note of the hierarchy, as the app writes one. */
export const nodeText = (uuid: string, title: string, more = ''): string =>
  `---\nuuid: ${uuid}\nkey: ${uuid}-key\ntitle: ${title}\ntype: task\nlevel: 5\nstatus: active\ncreated_at: 2026-01-01T00:00:00.000Z\nupdated_at: 2026-01-01T00:00:00.000Z\n${more}---\nWords.\n`
