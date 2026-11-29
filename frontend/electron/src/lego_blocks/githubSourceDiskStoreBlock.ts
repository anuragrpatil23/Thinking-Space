import { promises as fs } from 'fs';
import path from 'path';
import { githubCacheEvictionsBlock, type GithubSourceStoreBlock, type GithubTreeRowBlock } from './githubRepoSourceCoreBlock';

// What the desktop has downloaded from linked GitHub repos: a folder in the
// app's own data, never in the vault. A cache and nothing else. A repo's file
// list is one JSON file named by its id; a file is stored under its git blob
// sha, which names its content. Both names are checked before they touch the
// disk, so nothing the renderer or GitHub says can choose a path.

const ID = /^github~[A-Za-z0-9-]{1,39}~[A-Za-z0-9._-]{1,100}$/;
const SHA = /^[0-9a-f]{40}$/;
const USED_AT_STEP_MS = 60 * 60 * 1000;

export function createGithubSourceDiskStoreBlock(root: string, maxBytes?: number): GithubSourceStoreBlock {
  const trees = path.join(root, 'trees');
  const blobs = path.join(root, 'blobs');
  const treeFile = (id: string) => (ID.test(id) && !id.includes('..') ? path.join(trees, `${id}.json`) : null);
  const blobFile = (sha: string) => (SHA.test(sha) ? path.join(blobs, sha) : null);

  const write = async (file: string, data: string | Uint8Array) => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    await fs.writeFile(temp, data, { mode: 0o600 });
    await fs.rename(temp, file);
  };

  const store: GithubSourceStoreBlock = {
    async getTree(id) {
      const file = treeFile(id);
      if (!file) return null;
      try {
        const row = JSON.parse(await fs.readFile(file, 'utf8')) as GithubTreeRowBlock;
        return row && row.id === id && Array.isArray(row.files) ? row : null;
      } catch {
        return null;
      }
    },
    async putTree(row) {
      const file = treeFile(row.id);
      if (file) await write(file, JSON.stringify(row)).catch(() => undefined);
    },
    async deleteTree(id) {
      const file = treeFile(id);
      if (file) await fs.rm(file, { force: true }).catch(() => undefined);
    },
    async listTrees() {
      const names = await fs.readdir(trees).catch(() => [] as string[]);
      const rows = await Promise.all(names.filter(name => name.endsWith('.json')).map(name => store.getTree(name.slice(0, -5))));
      return rows.filter((row): row is GithubTreeRowBlock => row !== null);
    },
    async getBlob(sha) {
      const file = blobFile(sha);
      if (!file) return null;
      try {
        const bytes = await fs.readFile(file);
        // The file's time is when it was last opened, which is what eviction goes by.
        const now = Date.now();
        void fs.stat(file).then(stat => (now - stat.mtimeMs > USED_AT_STEP_MS ? fs.utimes(file, new Date(now), new Date(now)) : undefined)).catch(() => undefined);
        return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      } catch {
        return null;
      }
    },
    async putBlob(sha, bytes) {
      const file = blobFile(sha);
      if (!file) return;
      try {
        await write(file, bytes);
        const names = (await fs.readdir(blobs)).filter(name => SHA.test(name));
        const meta = await Promise.all(names.map(async (name) => {
          const stat = await fs.stat(path.join(blobs, name));
          return { sha: name, size: stat.size, usedAt: stat.mtimeMs };
        }));
        await store.deleteBlobs(githubCacheEvictionsBlock(meta, maxBytes));
      } catch { /* a full disk: the file was still read, it is only not kept */ }
    },
    async deleteBlobs(shas) {
      await Promise.all(shas.map((sha) => {
        const file = blobFile(sha);
        return file ? fs.rm(file, { force: true }).catch(() => undefined) : undefined;
      }));
    },
    async clear() {
      await fs.rm(root, { recursive: true, force: true }).catch(() => undefined);
    },
  };
  return store;
}
