// ⚠ SECURITY-CRITICAL — the page's Restart: it takes no argument, and starts and installs nothing.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).
//
// A newer version of this copy lies ready: built, checked and reviewed by the ship tool (frontend/scripts/ship), which
// puts it in by itself when nobody is at the Mac. The app only says so, and asks for it now when the person presses
// Restart. It starts nothing and installs nothing: it writes one empty request, and the tool's own job does the rest,
// after asking this app to quit as with ⌘Q. No Electron here, so tests run it.

import * as fs from 'fs';
import * as path from 'path';

/** Written by the tool when a version is ready, taken away when it is in; and while one is being put in. */
const READY = 'ready.json';
const UNDER_WAY = 'shipping.json';
/** Where the tool's job looks for what is asked of it. */
const ASK = path.join('asks', 'restart.json');

export interface ShipReadyBlock {
  isReady: () => boolean;
  /** False when there is nothing to restart for. */
  askRestart: () => boolean;
  /** Says when that changes, by the folder's own notice, without a timer. */
  watch: (onChange: (isReady: boolean) => void) => () => void;
}

/** Tells of any change in a folder. macOS begins a moment after it is asked, so what is so at the start is asked for (`isReady`). */
type WatchFolderBlock = (folder: string, onAny: () => void) => Pick<fs.FSWatcher, 'on' | 'close'>;

export function shipReadyBlock(place: string, watchFolder: WatchFolderBlock = fs.watch): ShipReadyBlock {
  const isThere = (name: string) => fs.existsSync(path.join(place, name));
  const isReady = () => isThere(READY) && !isThere(UNDER_WAY);
  return {
    isReady,
    askRestart: () => {
      if (!isReady()) return false;
      const file = path.join(place, ASK);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(`${file}.new`, JSON.stringify({ at: Date.now() }));
      fs.renameSync(`${file}.new`, file);
      return true;
    },
    watch: (onChange) => {
      let last = isReady();
      // The tool is set up on few Macs, and its folder is then there from before the app started.
      if (!fs.existsSync(place)) return () => undefined;
      const watcher = watchFolder(place, () => {
        const next = isReady();
        if (next === last) return;
        last = next;
        onChange(next);
      });
      watcher.on('error', () => watcher.close());
      return () => watcher.close();
    },
  };
}
