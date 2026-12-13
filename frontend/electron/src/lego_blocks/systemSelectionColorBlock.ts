import { BrowserWindow, nativeTheme, systemPreferences } from 'electron';

/* The colour macOS fills a selected row with: the person's accent, in the
   deeper shade white text stays readable on. Null anywhere but macOS, where
   the renderer uses its own default. Read-only, and takes nothing from the
   renderer. */

const CHANGED_CHANNEL = 'system:selection-color-changed';
/* macOS announces the change a moment before the new colour can be read. */
const SETTLE_MS = 300;

export function readSystemSelectionColorBlock(): string | null {
  if (process.platform !== 'darwin') return null;
  try {
    const color = systemPreferences.getColor('selected-content-background');
    return /^#[0-9a-f]{6}/i.test(color) ? color.slice(0, 7).toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Tells every window when the person changes it in System Settings. */
export function watchSystemSelectionColorBlock(): void {
  if (process.platform !== 'darwin') return;
  let last = readSystemSelectionColorBlock();
  let timer: NodeJS.Timeout | null = null;
  const onChanged = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const next = readSystemSelectionColorBlock();
      if (!next || next === last) return;
      last = next;
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) win.webContents.send(CHANGED_CHANNEL, next);
      }
    }, SETTLE_MS);
  };
  systemPreferences.subscribeNotification('AppleColorPreferencesChangedNotification', onChanged);
  /* Light and dark have their own shade of the same accent. */
  nativeTheme.on('updated', onChanged);
}
