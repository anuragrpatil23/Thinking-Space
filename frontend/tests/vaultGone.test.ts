// @vitest-environment jsdom
// The vault's folder was renamed, or its disk taken out, while the app is open. A write used to make
// a new folder in the old place and say "Saved" (docs/contracts/DURABILITY.md, "Writing a file").

import { afterEach, beforeEach, expect, it } from 'vitest'
import * as fsPromises from 'fs/promises'
import * as os from 'os'
import * as path from 'path'

import { ElectronVaultFS } from '@/services/lego_blocks/integrations/electronVaultFsBlock'
import { atomicWriteFileBlock } from '../electron/src/lego_blocks/atomicWriteBlock'

let dir: string
let vault: string
beforeEach(async () => {
  dir = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'gone-'))
  vault = path.join(dir, 'vault')
  await fsPromises.mkdir(vault)
  // As main answers
  Object.defineProperty(window, 'electronAPI', { configurable: true, value: {
    isElectron: true,
    exists: (root: string, at: string) => fsPromises.access(path.join(root, at)).then(() => true, () => false),
    write: (root: string, at: string, text: string) => atomicWriteFileBlock(path.join(root, at), text),
    writeBytesBase64: (root: string, at: string, text: string) => atomicWriteFileBlock(path.join(root, at), text),
    mkdir: (root: string, at: string) => fsPromises.mkdir(path.join(root, at), { recursive: true }),
  } })
})
afterEach(async () => {
  Reflect.deleteProperty(window, 'electronAPI')
  await fsPromises.rm(dir, { recursive: true, force: true })
})

it('makes nothing in the old place, and writes on when the folder is back', async () => {
  const fs = new ElectronVaultFS(vault)
  await fs.write('a.md', 'one')
  await fsPromises.rename(vault, `${vault}-moved`)
  await expect(fs.write('a.md', 'two')).rejects.toThrow('any more')
  await expect(fs.writeBytes('b.png', new Uint8Array([1]))).rejects.toThrow('any more')
  await expect(fs.mkdir('thoughts')).rejects.toThrow('any more')
  expect(await fsPromises.readdir(dir)).toEqual(['vault-moved'])

  await fsPromises.rename(`${vault}-moved`, vault)
  await fs.write('a.md', 'two')
  expect(await fsPromises.readFile(path.join(vault, 'a.md'), 'utf-8')).toBe('two')
})
