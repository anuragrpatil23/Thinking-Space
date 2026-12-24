// The iPhone's vault in memory: the shell's own plugin as VaultFolder.swift and VaultFileWrite.swift answer it
// (tried for real by scripts/ios-write/try.sh).

const refused = (code: string, message = code) => Object.assign(new Error(message), { code })

/** Like Capacitor's own: every name is a call to the shell, `then` too, so an await on the plugin itself fails. */
export function asPluginBlock<T extends object>(shell: T): T {
  return new Proxy(shell, {
    get: (all, name) => (name in all ? all[name as keyof T] : (_: unknown, fail?: (why: Error) => void) => fail?.(new Error(`"VaultWalk.${String(name)}()" is not implemented on ios`))),
  })
}

type Asked = { root: string; path: string }

/** What the shell says when it is only asked to look, of the files under `root/path`. */
export function madeUpLooksBlock(files: () => Map<string, string>) {
  const at = ({ root, path }: Asked) => (path ? `${root}/${path}` : root)
  const inside = (folder: string) => [...files().keys()].filter(name => name.startsWith(`${folder}/`)).map(name => name.slice(folder.length + 1))
  const entry = (name: string, isFolder: boolean, size = 0) => ({ name, isFolder, size, mtime: 1, ctime: 1 })
  const notThere = (path: string) => refused('NOT_THERE', `“${path}” does not exist: no such file or folder`)
  return {
    list: async (asked: Asked) => {
      const names = inside(at(asked))
      if (!names.length) throw notThere(asked.path)
      return { entries: [...new Set(names.map(name => name.split('/')[0]))].map(name => entry(name, !names.includes(name))) }
    },
    stat: async (asked: Asked) => {
      const text = files().get(at(asked))
      if (text === undefined && !inside(at(asked)).length) throw notThere(asked.path)
      return entry(asked.path.split('/').pop()!, text === undefined, text?.length)
    },
    isThere: async (asked: Asked) => {
      const standIn = at(asked).replace(/([^/]+)$/, '.$1.icloud')
      return { isThere: files().has(at(asked)) || files().has(standIn) || inside(at(asked)).length > 0 }
    },
    mkdir: async () => {},
    remove: async (asked: Asked) => { if (!files().delete(at(asked))) throw notThere(asked.path) },
  }
}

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
    /** What iCloud keeps beside a file, not settled yet, by path. */
    versions: new Map<string, { text: string; device: string; at: number }[]>(),
  }
  const shell = {
    ...madeUpLooksBlock(() => files),
    read: async ({ root, path, bytes }: Asked & { bytes?: boolean }) => {
      if (phone.neverComes.has(path)) return new Promise<never>(() => {})
      const data = files.get(`${root}/${path}`)
      if (data === undefined) throw new Error(`The file “${path}” couldn’t be opened because there is no such file.`)
      await new Promise(done => setTimeout(done, phone.readDelays.shift() ?? 0))
      return { data: bytes ? btoa(data) : data }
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
    versions: async ({ path }: Asked) => ({ versions: phone.versions.get(path) ?? [] }),
    settleVersions: async ({ path, texts }: Asked & { texts: string[] }) => {
      const left = (phone.versions.get(path) ?? []).filter(({ text }) => !texts.includes(text))
      phone.versions.set(path, left)
      return { left: left.length }
    },
    leftovers: async () => ({ files: phone.left.filter(({ temp }) => files.has(`vault/${temp}`)) }),
  }
  return { phone, shell: asPluginBlock(shell) }
}
