// VaultFileWrite.swift, really run on this Mac: ended at every step, beside another writer, held up, refused.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { expect, it } from 'vitest'

it.runIf(process.platform === 'darwin')('the iPhone writes a file whole, in one step, and never over something newer', async () => {
  const { stdout } = await promisify(execFile)('scripts/ios-write/try.sh', { timeout: 110_000 }).catch((error: { stdout?: string; message: string }) => ({ stdout: `${error.stdout ?? ''}\n${error.message}` }))
  expect(stdout).toContain('All as it should be.')
}, 120_000)
