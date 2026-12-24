// What the app keeps on this computer's disk, by what it is for: for the Debug panel. Sizes only; nothing is opened.
import { execFile } from 'child_process';
import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { resolveChildCwdBlock } from './childProcessCwdBlock';
import { readPersistedVaultRootBlock } from './vaultRootPersistenceBlock';

/** `web` holds a folder for each site or kind of page, by the name its storage has. */
export type DiskGroupIdBlock = 'web' | 'index' | 'app' | 'code' | 'logs' | 'other' | 'vault';
export interface DiskGroupBlock { id: DiskGroupIdBlock; bytes: number; items: Array<{ name: string; bytes: number }> }
export interface AppDiskUseBlock { readAt: number; groups: DiskGroupBlock[] }

const GROUP_OF: Record<string, DiskGroupIdBlock> = {
  IndexedDB: 'index',
  Cache: 'app', 'Code Cache': 'app', GPUCache: 'app', DawnGraphiteCache: 'app', DawnWebGPUCache: 'app', 'Service Worker': 'app',
  source: 'code', 'github-source': 'code',
  'launchd-logs': 'logs',
};
/** Counting takes seconds of a processor when there is much; it changes slowly. */
const GOOD_FOR_MS = 5 * 60_000;

/** `du -sk`: kilobytes, a tab, the path. */
export function parseDiskUseBlock(text: string): Map<string, number> {
  return new Map(text.split('\n').flatMap((line) => {
    const row = /^(\d+)\t(.+)$/.exec(line);
    return row ? [[row[2], Number(row[1]) * 1024] as [string, number]] : [];
  }));
}

/** How much each folder holds; one that is not there is left out. Empty where `du` cannot run. */
export function folderSizesBlock(folders: string[]): Promise<Map<string, number>> {
  if (folders.length === 0 || process.platform === 'win32') return Promise.resolve(new Map());
  return new Promise((resolve) => {
    execFile('/usr/bin/du', ['-sk', ...folders], { cwd: resolveChildCwdBlock(), timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }, (_error, stdout) => resolve(parseDiskUseBlock(String(stdout ?? ''))));
  });
}

/** The folders under their groups, the largest first; what is empty is left out. */
export function groupDiskUseBlock(folders: Array<{ group: DiskGroupIdBlock; name: string; bytes: number }>): DiskGroupBlock[] {
  const groups = new Map<DiskGroupIdBlock, DiskGroupBlock>();
  for (const { group, name, bytes } of folders) {
    if (bytes === 0) continue;
    const into = groups.get(group) ?? { id: group, bytes: 0, items: [] };
    into.bytes += bytes;
    into.items.push({ name, bytes });
    groups.set(group, into);
  }
  for (const group of groups.values()) group.items.sort((a, b) => b.bytes - a.bytes);
  return [...groups.values()].sort((a, b) => b.bytes - a.bytes);
}

const inside = (folder: string): string[] => { try { return fs.readdirSync(folder).filter((name) => name !== '.DS_Store'); } catch { return []; } };

async function count(): Promise<AppDiskUseBlock | null> {
  const data = app.getPath('userData');
  const vault = readPersistedVaultRootBlock();
  const places: Array<{ group: DiskGroupIdBlock; name: string; at: string }> = [
    ...inside(data).filter((name) => name !== 'Partitions').map((name) => ({ group: GROUP_OF[name] ?? 'other' as const, name, at: path.join(data, name) })),
    ...inside(path.join(data, 'Partitions')).map((name) => ({ group: 'web' as const, name, at: path.join(data, 'Partitions', name) })),
    ...(vault ? inside(path.join(vault, '.thinking-space')).map((name) => ({ group: 'vault' as const, name, at: path.join(vault, '.thinking-space', name) })) : []),
  ];
  if (places.length === 0) return null;
  const sizes = await folderSizesBlock(places.map(({ at }) => at));
  if (sizes.size === 0) return null;
  return { readAt: Date.now(), groups: groupDiskUseBlock(places.map(({ group, name, at }) => ({ group, name, bytes: sizes.get(at) ?? 0 }))) };
}

let last: AppDiskUseBlock | null = null;
let counting: Promise<void> | null = null;

/** What was counted last, at once; a count that is missing or old is begun and is there the next time somebody asks. */
export function appDiskUseBlock(): AppDiskUseBlock | null {
  if (!counting && (!last || Date.now() - last.readAt > GOOD_FOR_MS)) {
    counting = count().then((found) => { last = found ?? last; }, () => undefined).finally(() => { counting = null; });
  }
  return last;
}
