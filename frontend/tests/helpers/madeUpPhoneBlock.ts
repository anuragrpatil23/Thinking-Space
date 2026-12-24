// The iPhone's vault in memory: the shell's own plugin as VaultFileWrite.swift answers it (tried for real by
// scripts/ios-write/try.sh), and the Filesystem plugin as it is (ion-ios-filesystem 1.1.4), whose rename
// removes the file that is there before it moves the new one in. Nothing may write a note through that one.

import { vi } from 'vitest'

const refused = (code: string, message = code) => Object.assign(new Error(message), { code })

export function madeUpPhoneBlock() {
  const files = new Map<string, string>()
  const phone = {
    files,
    /** What iCloud or a person does just before the file system takes the new text. */
    beforeSwap: null as null | ((path: string) => void),
    /** Held up by iCloud, by path. */
    waits: new Set<string>(),
    /** Read, and iCloud never brings it. */
    neverComes: new Set<string>(),
    readDelays: [] as number[],
    writes: [] as string[],
    /** Ended writes that left a text beside its name. */
    left: [] as { temp: string; target: string; at: number }[],
    delays: [] as number[],
    byFilesystem: vi.fn(),
  }
  const need = (path: string) => { if (!files.has(path)) throw new Error(`'readFile' failed with: The file “${path}” doesn’t exist.`) }
  const shell = {
    read: async ({ root, path }: { root: string; path: string }) => {
      if (phone.neverComes.has(path)) return new Promise<never>(() => {})
      need(`${root}/${path}`)
      const data = files.get(`${root}/${path}`)
      await new Promise(done => setTimeout(done, phone.readDelays.shift() ?? 0))
      return { data }
    },
    write: async ({ root, path, data, bytes, expected, mustBeNew }: { root: string; path: string; data: string; bytes: boolean; expected?: string; mustBeNew: boolean }) => {
      const at = `${root}/${path}`
      await new Promise(done => setTimeout(done, phone.delays.shift() ?? 0))
      if (phone.waits.has(path)) throw refused('WAITED', 'Not saved yet: iCloud is still bringing this file to this device.')
      phone.beforeSwap?.(path)
      if (mustBeNew && files.has(at)) throw refused('EXISTS')
      if (expected !== undefined && !files.has(at)) throw refused('GONE')
      if (expected !== undefined && files.get(at) !== (bytes ? atob(expected) : expected)) throw refused('CHANGED')
      phone.writes.push(path)
      files.set(at, bytes ? atob(data) : data)
    },
    leftovers: async () => ({ files: phone.left.filter(({ temp }) => files.has(`vault/${temp}`)) }),
  }
  const filesystem = {
    Directory: { Documents: 'DOCUMENTS' },
    Encoding: { UTF8: 'utf8' },
    Filesystem: {
      readFile: async ({ path, encoding }: { path: string; encoding?: string }) => { need(path); return { data: encoding ? files.get(path) : btoa(files.get(path)!) } },
      stat: async ({ path }: { path: string }) => { need(path); return { size: files.get(path)!.length, mtime: 1000, ctime: 1000 } },
      mkdir: async () => {},
      readdir: async ({ path }: { path: string }) => {
        const names = new Map<string, string>()
        for (const file of files.keys()) {
          if (path && !file.startsWith(`${path}/`)) continue
          const [name, ...below] = file.slice(path ? path.length + 1 : 0).split('/')
          names.set(name, below.length ? 'directory' : 'file')
        }
        if (path && names.size === 0) throw new Error(`'readdir' failed with: The folder “${path}” doesn’t exist.`)
        return { files: [...names].map(([name, type]) => ({ name, type })) }
      },
      deleteFile: async ({ path }: { path: string }) => { need(path); files.delete(path) },
      writeFile: phone.byFilesystem,
      appendFile: phone.byFilesystem,
      rename: phone.byFilesystem,
      copy: phone.byFilesystem,
    },
  }
  return { phone, shell, filesystem }
}
