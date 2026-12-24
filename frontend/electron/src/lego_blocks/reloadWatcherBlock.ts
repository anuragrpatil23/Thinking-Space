import { app } from 'electron';
import chokidar from 'chokidar';
import { join } from 'path';
import type { ElectronCapacitorApp } from '../setup';

// Define components for a watcher to detect when the webapp is changed so we can reload in Dev mode.
const reloadWatcher = {
  debouncer: null,
  ready: false,
  watcher: null,
};

export function setupReloadWatcher(electronCapacitorApp: Pick<ElectronCapacitorApp, 'getMainWindow'>): void {
  // Properly close any existing watcher before creating a new one to prevent
  // file descriptor leaks and memory growth during dev mode reloads
  if (reloadWatcher.watcher) {
    reloadWatcher.watcher.close().catch(() => { /* best-effort cleanup */ });
    reloadWatcher.watcher = null;
  }
  reloadWatcher.watcher = chokidar
    .watch(join(app.getAppPath(), 'app'), {
      ignored: /[/\\]\./,
      persistent: true,
    })
    .on('ready', () => {
      reloadWatcher.ready = true;
    })
    .on('all', (_event, _path) => {
      if (reloadWatcher.ready) {
        clearTimeout(reloadWatcher.debouncer);
        reloadWatcher.debouncer = setTimeout(async () => {
          electronCapacitorApp.getMainWindow().webContents.reload();
          reloadWatcher.ready = false;
          clearTimeout(reloadWatcher.debouncer);
          reloadWatcher.debouncer = null;
          setupReloadWatcher(electronCapacitorApp);
        }, 1500);
      }
    });
}
