import Dexie, { type Table } from 'dexie'
import type { GithubTreeFileBlock } from '@/services/lego_blocks/units/githubRepoTreeBlock'

// What has been downloaded from linked GitHub repos, kept on the device so a
// repo opens without a connection. It is a cache and nothing else: every row
// can be fetched again, and removing a repo removes its rows. A file is stored
// under its git blob sha, which names its content, so a stored file never goes
// stale and an unchanged file is never downloaded twice.

export interface GithubTreeRowBlock {
  /** The linked folder id, `github~owner~repo`. */
  id: string
  branch: string
  commitSha: string
  /** When the branch's newest commit was made, in milliseconds. */
  committedAt: number
  /** GitHub's ETag for the branch, sent back so an unchanged branch costs nothing to check. */
  etag: string | null
  files: GithubTreeFileBlock[]
}

export interface GithubSourceStoreBlock {
  getTree(id: string): Promise<GithubTreeRowBlock | null>
  putTree(row: GithubTreeRowBlock): Promise<void>
  deleteTree(id: string): Promise<void>
  listTrees(): Promise<GithubTreeRowBlock[]>
  getBlob(sha: string): Promise<Uint8Array | null>
  putBlob(sha: string, bytes: Uint8Array): Promise<void>
  deleteBlobs(shas: string[]): Promise<void>
  clear(): Promise<void>
}

interface BlobRow { sha: string; bytes: Uint8Array }
interface BlobMetaRow { sha: string; size: number; usedAt: number }

// Past this, the files opened longest ago are dropped until the cache is back under four fifths of it.
export const GITHUB_CACHE_MAX_BYTES_BLOCK = 400 * 1024 * 1024
const USED_AT_STEP_MS = 60 * 60 * 1000

/** The blob shas to drop, oldest use first, so the total fits again. Empty when it already fits. */
export function githubCacheEvictionsBlock(meta: Array<{ sha: string; size: number; usedAt: number }>, maxBytes = GITHUB_CACHE_MAX_BYTES_BLOCK): string[] {
  let total = meta.reduce((sum, row) => sum + row.size, 0)
  if (total <= maxBytes) return []
  const drop: string[] = []
  for (const row of [...meta].sort((a, b) => a.usedAt - b.usedAt)) {
    if (total <= maxBytes * 0.8) break
    drop.push(row.sha)
    total -= row.size
  }
  return drop
}

class GithubSourceDB extends Dexie {
  trees!: Table<GithubTreeRowBlock>
  blobs!: Table<BlobRow>
  blobMeta!: Table<BlobMetaRow>

  constructor() {
    super('ThinkingSpaceGithubSource')
    this.version(1).stores({ trees: '&id', blobs: '&sha', blobMeta: '&sha' })
  }
}

let db: GithubSourceDB | null = null
const getDb = () => (db ??= new GithubSourceDB())

/** The on-device store. Every failure reads as "not cached": the source then fetches, or says it cannot. */
export const githubSourceDexieStoreBlock: GithubSourceStoreBlock = {
  async getTree(id) {
    return (await getDb().trees.get(id).catch(() => undefined)) ?? null
  },
  async putTree(row) {
    await getDb().trees.put(row).catch(() => undefined)
  },
  async deleteTree(id) {
    await getDb().trees.delete(id).catch(() => undefined)
  },
  async listTrees() {
    return getDb().trees.toArray().catch(() => [])
  },
  async getBlob(sha) {
    const row = await getDb().blobs.get(sha).catch(() => undefined)
    if (!row) return null
    const now = Date.now()
    void getDb().blobMeta.get(sha).then((meta) => {
      if (meta && now - meta.usedAt > USED_AT_STEP_MS) return getDb().blobMeta.put({ ...meta, usedAt: now })
    }).catch(() => undefined)
    return row.bytes
  },
  async putBlob(sha, bytes) {
    try {
      const store = getDb()
      await store.transaction('rw', store.blobs, store.blobMeta, async () => {
        await store.blobs.put({ sha, bytes })
        await store.blobMeta.put({ sha, size: bytes.byteLength, usedAt: Date.now() })
      })
      const drop = githubCacheEvictionsBlock(await store.blobMeta.toArray())
      if (drop.length > 0) await this.deleteBlobs(drop)
    } catch { /* a full or unavailable store: the file was still read, it is only not kept */ }
  },
  async deleteBlobs(shas) {
    if (shas.length === 0) return
    const store = getDb()
    await store.transaction('rw', store.blobs, store.blobMeta, async () => {
      await store.blobs.bulkDelete(shas)
      await store.blobMeta.bulkDelete(shas)
    }).catch(() => undefined)
  },
  async clear() {
    const store = getDb()
    await Promise.all([store.trees.clear(), store.blobs.clear(), store.blobMeta.clear()]).catch(() => undefined)
  },
}
