// A disk that can lose its power at any step, for tests of code that writes files
// through Node (`tests/writersCutOff.test.ts`). Real files in a real folder; only the
// calls that change something are counted, and one of them can be the last.
//
// What a cut leaves: a write stopped in its middle has half its bytes, nothing after
// it happens (no tidying up either), and a file whose bytes were never flushed (`fsync`)
// has lost half of them, also when it was renamed since. That last one is what a
// temporary file and a rename alone do not protect against.

import type * as Fs from 'node:fs'

export class PowerCutError extends Error {
  constructor() { super('the power went') }
}

type Data = string | Uint8Array
const half = (data: Data) => Buffer.from(data as string).subarray(0, Math.floor(Buffer.from(data as string).length / 2))

export function createPowerCutBlock(real: typeof Fs) {
  let step = 0
  let last = Infinity
  let isOff = false
  let unreadable: string | null = null
  /** Files with bytes that are not on the disk yet. */
  const loose = new Set<string>()
  const opened = new Map<number, string>()

  /** One change to the disk. `partly` is what is left of it when the power goes during it. */
  function change<T>(run: () => T, partly?: () => void): T {
    if (isOff) throw new PowerCutError()
    step += 1
    if (step >= last) {
      partly?.()
      isOff = true
      throw new PowerCutError()
    }
    return run()
  }
  const nameOf = (target: unknown) => (typeof target === 'number' ? opened.get(target) ?? '' : String(target))
  function write(target: Fs.PathOrFileDescriptor, data: Data, options?: Fs.WriteFileOptions) {
    loose.add(nameOf(target))
    return change(() => real.writeFileSync(target, data, options), () => real.writeFileSync(target, half(data), options))
  }
  function append(target: string, data: Data) {
    return change(() => real.appendFileSync(target, data), () => real.appendFileSync(target, half(data)))
  }
  function rename(from: string, to: string) {
    change(() => real.renameSync(from, to))
    if (loose.delete(from)) loose.add(to); else loose.delete(to)
  }
  function open(file: string, flags: Fs.OpenMode = 'r', mode?: Fs.Mode) {
    const isRead = flags === 'r' || (typeof flags === 'number' && (flags & (real.constants.O_WRONLY | real.constants.O_RDWR)) === 0)
    const fd = isRead ? real.openSync(file, flags) : change(() => real.openSync(file, flags, mode))
    opened.set(fd, file)
    return fd
  }
  function sync(fd: number) {
    change(() => undefined)
    loose.delete(opened.get(fd) ?? '')
  }
  function read(target: Fs.PathOrFileDescriptor, options?: unknown) {
    if (unreadable !== null && nameOf(target) === unreadable) throw Object.assign(new Error('EIO: i/o error, read'), { code: 'EIO' })
    return real.readFileSync(target, options as 'utf-8')
  }
  const copy = (from: string, to: string) => write(to, real.readFileSync(from))

  const sync_ = {
    writeFileSync: write,
    appendFileSync: append,
    renameSync: rename,
    openSync: open,
    fsyncSync: sync,
    readFileSync: read,
    copyFileSync: copy,
    chmodSync: (file: string, mode: Fs.Mode) => change(() => real.chmodSync(file, mode)),
    unlinkSync: (file: string) => change(() => real.unlinkSync(file)),
    rmSync: (file: string, options?: Fs.RmOptions) => change(() => real.rmSync(file, options)),
  }
  const promises = {
    ...real.promises,
    writeFile: async (file: string, data: Data, options?: Fs.WriteFileOptions) => write(file, data, options),
    appendFile: async (file: string, data: Data) => append(file, data),
    rename: async (from: string, to: string) => rename(from, to),
    readFile: async (file: string, options?: unknown) => read(file, options),
    copyFile: async (from: string, to: string) => copy(from, to),
    chmod: async (file: string, mode: Fs.Mode) => sync_.chmodSync(file, mode),
    unlink: async (file: string) => sync_.unlinkSync(file),
    rm: async (file: string, options?: Fs.RmOptions) => sync_.rmSync(file, options),
    open: async (file: string, flags?: Fs.OpenMode, mode?: Fs.Mode) => {
      const fd = open(file, flags, mode)
      return {
        writeFile: async (data: Data, options?: Fs.WriteFileOptions) => write(fd, data, options),
        readFile: async () => read(fd),
        stat: async () => real.fstatSync(fd),
        sync: async () => sync(fd),
        close: async () => real.closeSync(fd),
      }
    },
  }

  return {
    fs: { ...real, ...sync_, promises },
    promises,
    /** Runs a write whose nth change to the disk is the last thing that happens, then lets the power go. How many changes it made. */
    async cutAt(nth: number, work: () => unknown): Promise<number> {
      step = 0
      last = nth
      loose.clear()
      try {
        await work()
      } catch (error) {
        if (!isOff) throw error
      }
      isOff = false
      last = Infinity
      for (const file of loose) if (real.existsSync(file)) real.writeFileSync(file, half(real.readFileSync(file)))
      loose.clear()
      return step
    },
    /** Runs `work` while this file is there and cannot be read. */
    async whileUnreadable(file: string, work: () => unknown): Promise<void> {
      unreadable = file
      try { await work() } catch { /* a refusal is right */ } finally { unreadable = null }
    },
  }
}
