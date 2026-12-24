import { app, type WebContents } from 'electron';
import type { HeavyPartsBlock } from './heavyWatchBlock';
import { readPartMemoryBlock } from './processMemoryBlock';

/** What each part of the app holds by macOS's own count; `pages`: the app's own windows. Null where there is no such count. */
export async function appMemoryPartsBlock(pages: Iterable<WebContents>): Promise<HeavyPartsBlock | null> {
  const kinds = new Map(app.getAppMetrics().map(({ pid, type }) => [pid, type]));
  const held = await readPartMemoryBlock([...kinds.keys()]);
  if (!held) return null;
  const own = new Set([...pages].filter((each) => !each.isDestroyed()).map((each) => each.getOSProcessId()));
  const parts = { main: 0, graphics: 0, pages: 0, page: 0, other: 0 };
  for (const [pid, { bytes }] of held) {
    if (own.has(pid)) { parts.pages += bytes; parts.page = Math.max(parts.page, bytes); }
    else parts[pid === process.pid ? 'main' : kinds.get(pid) === 'GPU' ? 'graphics' : 'other'] += bytes;
  }
  return parts;
}
