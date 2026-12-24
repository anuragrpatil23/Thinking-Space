import * as fs from 'fs';
import * as path from 'path';

// A small JSON file that is changed by writing it whole again (profiles, choices).
// Without Electron: `thinkspc settings` changes the same files.

/**
 * What the file holds, for code about to write it again. Null when there is no
 * file or nothing in it. One that is there and cannot be read throws: taken for
 * empty, the write after it would replace everything the file held. Text that is
 * not JSON is moved aside, whole, so the write neither fails for ever nor ends it.
 */
export function readJsonToChangeSyncBlock(file: string): unknown {
  let raw: string;
  try {
    raw = fs.readFileSync(file, 'utf-8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new Error(`${path.basename(file)} could not be read just now, so nothing was changed. Try again.`);
  }
  if (!raw.trim()) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    const aside = `${file}.unreadable-${Date.now()}`;
    fs.renameSync(file, aside);
    console.warn(`[settings] ${path.basename(file)} is damaged. It is kept as ${path.basename(aside)}, and a new one is started.`);
    return null;
  }
}
