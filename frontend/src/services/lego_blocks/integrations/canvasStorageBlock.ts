import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'
import { mergeCanvasTilesBlock } from '@/services/lego_blocks/units/canvasTilesMergeBlock'
import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'

export interface CanvasStorageAdapter {
  /** Null when there is no board yet. Throws when there is one that cannot be read. */
  read(): Promise<CanvasTile[] | null>
  /** Throws when it did not land. */
  write(tiles: CanvasTile[]): Promise<void>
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

  // A write that has not landed is also kept on this device, with what it is a
  // change to, so that the next read can bring it back: on leaving, or after a crash.
  const keptKey = `thinkspc:canvas-unsaved:${config.path}`
  const keep = (text: string) => { try { localStorage.setItem(keptKey, text) } catch { /* full: the write itself still counts */ } }
  const kept = (): { known: CanvasTile[]; mine: CanvasTile[] } | null => {
    try { return JSON.parse(localStorage.getItem(keptKey) ?? 'null') } catch { return null }
  }

  function boardIn(raw: string | null): CanvasFile | null {
    if (raw === null || raw.trim() === '') return null
    const parsed = JSON.parse(raw) as CanvasFile
    if (parsed?.version !== config.version || !Array.isArray(parsed.tiles)) {
      throw new Error(`"${config.path}" is not a board this version of the app can read.`)
    }
    return parsed
  }

  return {
    // In turn with the writes, so a read never misses one asked for before it.
    read: () => inTurnBlock(config.path, async () => {
      const tiles = boardIn(await readIfThereBlock(getVaultFS(), config.path))?.tiles ?? null
      known = tiles ?? []
      const unsaved = kept()
      return unsaved ? mergeCanvasTilesBlock({ ...unsaved, disk: known }) : tiles
    }),
    write: async (tiles) => {
      let unsaved = ''
      await changeFileBlock(config.path, (raw) => {
        unsaved = JSON.stringify({ known, mine: tiles })
        keep(unsaved)
        const disk = boardIn(raw)
        const payload: CanvasFile = {
          ...disk,
          version: config.version,
          tiles: disk ? mergeCanvasTilesBlock({ known, mine: tiles, disk: disk.tiles }) : tiles,
        }
        return JSON.stringify(payload, null, 2)
      })
      known = tiles
      try { if (localStorage.getItem(keptKey) === unsaved) localStorage.removeItem(keptKey) } catch { /* no store */ }
    },
  }
}
