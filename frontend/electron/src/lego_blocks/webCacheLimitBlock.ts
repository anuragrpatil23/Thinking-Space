// What a site shown in the app may keep of its saved pages. Chromium lets each site's storage grow to
// gigabytes on a large disk: one small card on Home held 1.9 GB, all web pages together 3.9 (2026-12-24).
// Once at a start, a site past the limit has its saved pages, pictures and compiled scripts cleared; it
// loads them again when it is next shown. Sign-ins (cookies) and what a site itself stored stay.
import { app, session } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { folderSizesBlock } from './appDiskUseBlock';

export const WEB_CACHE_LIMIT_BYTES_BLOCK = 300 * 1024 * 1024;
/** The only folders that count, and the only ones cleared. */
const SAVED = ['Cache', 'Code Cache'];

/** The names whose saved folders together pass the limit. Another profile's storage is the app itself, not a site. */
export function sitesPastLimitBlock(names: string[], sizeOf: (name: string, folder: string) => number, limit = WEB_CACHE_LIMIT_BYTES_BLOCK): string[] {
  return names.filter((name) => !name.startsWith('profile-') && SAVED.reduce((sum, folder) => sum + sizeOf(name, folder), 0) > limit);
}

/** Never throws. */
export async function limitWebCachesBlock(): Promise<void> {
  try {
    const root = path.join(app.getPath('userData'), 'Partitions');
    const names = fs.existsSync(root) ? fs.readdirSync(root) : [];
    const at = (name: string, folder: string) => path.join(root, name, folder);
    const sizes = await folderSizesBlock(names.flatMap((name) => SAVED.map((folder) => at(name, folder))).filter((folder) => fs.existsSync(folder)));
    for (const name of sitesPastLimitBlock(names, (each, folder) => sizes.get(at(each, folder)) ?? 0)) {
      const site = session.fromPartition(`persist:${name}`);
      await site.clearCache();
      await site.clearCodeCaches({ urls: [] });
      console.log(`[web cache] cleared the saved pages of ${name}`);
    }
  } catch (err) {
    console.warn('[web cache] could not be limited', err);
  }
}
