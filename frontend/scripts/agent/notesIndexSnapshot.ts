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
  type LinkRecord,
  type NodeRecord,
} from '../../src/services/lego_blocks/integrations/dbBlock'

interface CliCacheSnapshot {
  version: number
  vaultRoot: string
  savedAt: string
  lastSyncTimestamp: number
  nodes: NodeRecord[]
  links: Omit<LinkRecord, 'id'>[]
}

/** 2: notes without a uuid have rows (2026-12-24); a snapshot from before lacks them, so it is made anew. */
const CLI_CACHE_VERSION = 2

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
  if (!Array.isArray(snapshot.nodes) || !Array.isArray(snapshot.links)) return null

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
    lastSyncTimestamp: Math.floor(Date.now() / 1000),
    nodes,
    links,
  }
  await atomicWriteFileBlock(cachePath, JSON.stringify(snapshot), 'utf-8', 0o600)
}
