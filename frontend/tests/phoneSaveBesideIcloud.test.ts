// @vitest-environment jsdom
// A save on the phone while iCloud brings the same note from the Mac. The plugin's rename is here as it
// really is (IONFILEManager 1.1.4, shouldPerformDualPathOperation): it removes the file that is there,
// and then moves the new one in. Each of these loses something today: `it.fails` turns red when it is mended,
// and is then a plain `it`. docs/contracts/DURABILITY.md.

import { beforeEach, expect, it, vi } from 'vitest'

import { CapacitorVaultFS } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { readMarkdownDocument, saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'
import { rebaseBufferOntoWriteBlock } from '@/services/lego_blocks/units/noteComposerBlock'

const phone = vi.hoisted(() => ({
  files: new Map<string, string>(),
  stopped: false,
  /** Called between the two steps of a rename onto `to`. */
  between: null as null | ((to: string) => void),
  /** Called before a file is written. */
  beforeWrite: null as null | ((path: string) => void),
}))
vi.mock('@capacitor/filesystem', () => {
  const alive = () => { if (phone.stopped) throw new Error('the app has ended') }
  const need = (path: string) => { if (!phone.files.has(path)) throw new Error('no such file') }
  return {
    Directory: { Documents: 'DOCUMENTS' },
    Encoding: { UTF8: 'utf8' },
    Filesystem: {
      writeFile: async ({ path, data }: { path: string; data: string }) => { alive(); phone.beforeWrite?.(path); phone.files.set(path, data) },
      readFile: async ({ path }: { path: string }) => { alive(); need(path); return { data: phone.files.get(path) } },
      deleteFile: async ({ path }: { path: string }) => { alive(); need(path); phone.files.delete(path) },
      mkdir: async () => { alive() },
      stat: async ({ path }: { path: string }) => { alive(); need(path); return { size: phone.files.get(path)!.length, mtime: 1000, ctime: 1000 } },
      readdir: async ({ path }: { path: string }) => {
        alive()
        const names = new Map<string, string>()
        for (const file of phone.files.keys()) {
          if (!file.startsWith(`${path}/`)) continue
          const [name, ...below] = file.slice(path.length + 1).split('/')
          names.set(name, below.length ? 'directory' : 'file')
        }
        return { files: [...names].map(([name, type]) => ({ name, type })) }
      },
      rename: async ({ from, to }: { from: string; to: string }) => {
        alive(); need(from)
        phone.files.delete(to)
        phone.between?.(to)
        alive()
        if (phone.files.has(to)) throw new Error('already exists')
        phone.files.set(to, phone.files.get(from)!)
        phone.files.delete(from)
      },
    },
  }
})

const NOTE = 'vault/a.md'
const texts = () => [...phone.files.values()].join('\n---\n')
let fs: CapacitorVaultFS
beforeEach(() => {
  phone.files.clear(); phone.stopped = false; phone.between = null; phone.beforeWrite = null
  fs = new CapacitorVaultFS('vault'); setVaultFSInstance(fs)
})

it.fails('1. ended in the middle of a save, the note is still there under its name', async () => {
  phone.files.set(NOTE, 'old')
  phone.between = to => { if (to === NOTE) phone.stopped = true }
  await fs.write('a.md', 'new').catch(() => undefined)
  expect(phone.files.has(NOTE)).toBe(true)
})

it.fails('2. a version from the Mac that lands during the rename is not removed', async () => {
  phone.files.set(NOTE, 'old')
  let landed = false
  phone.between = to => { if (to === NOTE && !landed) { landed = true; phone.files.set(NOTE, 'written on the Mac') } }
  await fs.write('a.md', 'new').catch(() => undefined)
  expect(texts()).toContain('written on the Mac')
})

it.fails('3. a version from the Mac that lands between the check and the write is not lost', async () => {
  phone.files.set(NOTE, 'old')
  const { mtime, hash, content } = await readMarkdownDocument('a.md')
  phone.beforeWrite = path => { if (path.includes('/.a.md.thinkspc-tmp-')) phone.files.set(NOTE, 'written on the Mac') }
  await saveMarkdownDocument({ path: 'a.md', content: 'typed on the phone', baseMtime: mtime, baseHash: hash, baseContent: content }).catch(() => undefined)
  expect(texts()).toContain('written on the Mac')
})

it.fails('4. both changed the same line: the other text is still somewhere after a minute of typing', async () => {
  phone.files.set(NOTE, 'Buy milk')
  const mac = 'Buy bread for Sunday'
  let typed = rebaseBufferOntoWriteBlock({ submitted: 'Buy milk', onDisk: mac, current: 'Buy apples' })
  phone.files.set(NOTE, mac)
  for (let save = 0; save < 8; save += 1) {
    const at = await readMarkdownDocument('a.md')
    typed += ` ${save}`
    await saveMarkdownDocument({ path: 'a.md', content: typed, baseMtime: at.mtime, baseHash: at.hash })
    await new Promise(resolve => setTimeout(resolve, 3))
  }
  expect(texts()).toContain(mac)
})
