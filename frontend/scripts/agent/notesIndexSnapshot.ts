// The notes index kept between two runs of the command line, so that the second starts warm.

import * as fsPromises from 'node:fs/promises'
import { homedir } from 'node:os'
import * as path from 'node:path'
import { atomicWriteFileBlock } from '../../electron/src/lego_blocks/atomicWriteBlock'
import {
  bulkUpsertLinks,
  bulkUpsertNodes,
  clearAll,
  clearAllLinks,
  getAllLinks,
  getAllNodes,
  getVaultFileIndexRecords,
  replaceVaultFileIndex,
  type LinkRecord,
  type NodeRecord,
  type VaultFileRecord,
} from '../../src/services/lego_blocks/integrations/dbBlock'
import { trustVaultIndexOrch } from '../../src/services/orchestrators/vaultSyncOrch'

interface CliCacheSnapshot {
  version: number
  vaultRoot: string
  savedAt: string
  /** Every note's time and size as it was read, so that only what changed since is read again. */
  files: VaultFileRecord[]
  nodes: NodeRecord[]
  links: Omit<LinkRecord, 'id'>[]
}

/** 2: notes without a uuid have rows (2026-12-24); a snapshot from before lacks them, so it is made anew.
 *  3: with the list of files (2026-12-25); without it every command read and wrote every note again. */
const CLI_CACHE_VERSION = 3

function getCliCachePath(): string {
  return path.join(homedir(), '.thinking-space', 'cli-cache.json')
}

export async function tryLoadCliCache(vaultRoot: string): Promise<CliCacheSnapshot | null> {
  const cachePath = getCliCachePath()
  let raw: string
  try {
    raw = await fsPromises.readFile(cachePath, 'utf-8')
  } catch {
    return null
  }
  let snapshot: CliCacheSnapshot
  try {
    snapshot = JSON.parse(raw)
  } catch (err) {
    console.warn(`[cli-cache] invalid JSON at ${cachePath}: ${err instanceof Error ? err.message : String(err)}`)
    return null
  }
  if (snapshot.version !== CLI_CACHE_VERSION) return null
  if (path.resolve(snapshot.vaultRoot) !== path.resolve(vaultRoot)) return null
  if (!Array.isArray(snapshot.nodes) || !Array.isArray(snapshot.links) || !Array.isArray(snapshot.files)) return null

  // Hydrate the in-memory DB. clearAll first to be safe — there should be
  // nothing in the fresh fake-indexeddb yet, but defensive against future
  // changes that might prime it.
  await clearAll()
  await clearAllLinks()
  // Drop synthetic 'id' from cached nodes so Dexie reassigns them on insert.
  const nodes = snapshot.nodes.map((n) => {
    const { id: _id, ...rest } = n as NodeRecord & { id?: number }
    return rest as Omit<NodeRecord, 'id'>
  })
  await bulkUpsertNodes(nodes)
  await bulkUpsertLinks(snapshot.links)
  await replaceVaultFileIndex(snapshot.files)
  trustVaultIndexOrch()
  return snapshot
}

export async function saveCliCache(vaultRoot: string): Promise<void> {
  const cachePath = getCliCachePath()
  const nodes = await getAllNodes()
  const links = (await getAllLinks()).map((l) => {
    const { id: _id, ...rest } = l
    return rest
  })
  const snapshot: CliCacheSnapshot = {
    version: CLI_CACHE_VERSION,
    vaultRoot: path.resolve(vaultRoot),
    savedAt: new Date().toISOString(),
    files: await getVaultFileIndexRecords(),
    nodes,
    links,
  }
  await atomicWriteFileBlock(cachePath, JSON.stringify(snapshot), 'utf-8', 0o600)
}
