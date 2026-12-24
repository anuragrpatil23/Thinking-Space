import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { readCanvasTilesBlock } from '@/services/lego_blocks/units/canvasTilesReadBlock'
import { mergeCanvasTilesBlock } from '@/services/lego_blocks/units/canvasTilesMergeBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'

export interface CanvasStorageAdapter {
  /** Null when there is no board yet. Throws when there is one that cannot be read. */
  read(): Promise<CanvasTile[] | null>
  /** The same for who only shows the board: a board open beside it is no less a change to what it had read. */
  look(): Promise<CanvasTile[] | null>
  /** Throws when it did not land. */
  write(tiles: CanvasTile[]): Promise<void>
  /** What stands in the file now, and what the board here was a change to until now: `mergeCanvasTilesBlock` puts them
   *  together. Null when there is nothing new. From then on a write is a change to what stands there: no write may be
   *  asked for with tiles from before. */
  catchUp(): Promise<{ known: CanvasTile[]; disk: CanvasTile[] } | null>
  /** Changes tiles in the file itself, whatever boards are open; they see it when they catch up. */
  changeOnDisk(change: (tiles: CanvasTile[]) => CanvasTile[]): Promise<void>
}

interface CanvasFile {
  version: number
  tiles: CanvasTile[]
}

export interface CanvasStorageConfig {
  /** Vault-relative path for the JSON file (e.g. `.thinking-space/home-canvas.json`). */
  path: string
  /** Vault-relative directory ensured before write (e.g. `.thinking-space`). */
  dir: string
  /** Schema version; a file of another version is refused, never written over. */
  version: number
}

export function createCanvasStorageAdapter(config: CanvasStorageConfig): CanvasStorageAdapter {
  /** The tiles this window last read or wrote: what its next write is a change to. */
  let known: CanvasTile[] = []
  let chain: Promise<unknown> = Promise.resolve()

  // A write that has not landed is also kept on this device, with what it is a
  // change to, so that the next read can bring it back: on leaving, or after a crash.
  const keptKey = `thinkspc:canvas-unsaved:${config.path}`
  const keep = (text: string) => { try { localStorage.setItem(keptKey, text) } catch { /* full: the write itself still counts */ } }
  const kept = (): { known: CanvasTile[]; mine: CanvasTile[] } | null => {
    try { return JSON.parse(localStorage.getItem(keptKey) ?? 'null') } catch { return null }
  }

  const withUnsaved = (tiles: CanvasTile[] | null) => {
    const unsaved = kept()
    return unsaved ? mergeCanvasTilesBlock({ ...unsaved, disk: tiles ?? [] }) : tiles
  }

  /** Reads and writes one after another, so a read never misses a write asked for before it. */
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = chain.then(work, work)
    chain = next.catch(() => undefined)
    return next
  }

  async function onDisk(): Promise<CanvasFile | null> {
    return parse(await readIfThereBlock(getVaultFS(), config.path))
  }

  function parse(raw: string | null): CanvasFile | null {
    if (raw === null || raw.trim() === '') return null
    const parsed = JSON.parse(raw) as CanvasFile
    if (parsed?.version !== config.version || !Array.isArray(parsed.tiles)) {
      throw new Error(`"${config.path}" is not a board this version of the app can read.`)
    }
    return { ...parsed, tiles: readCanvasTilesBlock(parsed.tiles) }
  }

  /** Written only over what was read: when another window or computer came in between, it is read again. */
  async function put(next: (disk: CanvasTile[] | null) => CanvasTile[] | null): Promise<void> {
    const fs = getVaultFS()
    for (let attempt = 1; ; attempt += 1) {
      const raw = await readIfThereBlock(fs, config.path)
      const disk = parse(raw)
      const tiles = next(disk?.tiles ?? null)
      if (tiles === null || (disk && JSON.stringify(tiles) === JSON.stringify(disk.tiles))) return
      const payload: CanvasFile = { ...disk, version: config.version, tiles }
      await fs.mkdir(config.dir)
      try {
        return await fs.write(config.path, JSON.stringify(payload, null, 2), { expected: raw })
      } catch (error) {
        if (!(error instanceof VaultFileChangedError) || attempt === 5) throw error
      }
    }
  }

  return {
    read: () => inTurn(async () => {
      const tiles = (await onDisk())?.tiles ?? null
      known = tiles ?? []
      return withUnsaved(tiles)
    }),
    look: () => inTurn(async () => withUnsaved((await onDisk())?.tiles ?? null)),
    write: (tiles) => inTurn(async () => {
      const unsaved = JSON.stringify({ known, mine: tiles })
      keep(unsaved)
      await put(disk => disk ? mergeCanvasTilesBlock({ known, mine: tiles, disk }) : tiles)
      known = tiles
      try { if (localStorage.getItem(keptKey) === unsaved) localStorage.removeItem(keptKey) } catch { /* no store */ }
    }),
    catchUp: () => inTurn(async () => {
      const disk = (await onDisk())?.tiles
      if (!disk || JSON.stringify(disk) === JSON.stringify(known)) return null
      const before = known
      known = disk
      return { known: before, disk }
    }),
    changeOnDisk: change => inTurn(() => put(disk => disk && change(disk))),
  }
}
