import { ipcMain, webContents, type WebContents } from 'electron';

/**
 * Tells one web page whether to show its dark or its light look, whatever the
 * app's own mode (`nativeTheme.themeSource` is for the whole app). For a web
 * card on the home canvas, which can be dark while the app is light.
 *
 * Electron has no setting for this per page, so it goes through the page's
 * debugger with one fixed command, `Emulation.setEmulatedMedia` for
 * `prefers-color-scheme`. The command is written here and nowhere else: the
 * window names a page it holds and 'dark', 'light' or null, never a command.
 * Nothing about the page is read or recoloured; one without a dark look of its
 * own stays as it is.
 */

export type PageColorSchemeBlock = 'dark' | 'light';

const wanted = new Map<number, PageColorSchemeBlock>();

async function applyBlock(guest: WebContents): Promise<boolean> {
  const scheme = wanted.get(guest.id);
  if (!scheme || guest.isDestroyed()) return false;
  try {
    if (!guest.debugger.isAttached()) guest.debugger.attach('1.3');
    await guest.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
    return true;
  } catch {
    return false; // the developer tools hold the page: told again when they close
  }
}

function letGoBlock(guest: WebContents): void {
  wanted.delete(guest.id);
  // Detaching also undoes what the command set
  try { if (guest.debugger.isAttached()) guest.debugger.detach(); } catch { /* the page has gone */ }
}

function followBlock(guest: WebContents): void {
  const id = guest.id;
  const again = () => { void applyBlock(guest); };
  guest.on('devtools-closed', again);
  guest.on('did-navigate', again);
  guest.once('destroyed', () => { wanted.delete(id); followed.delete(id); });
}
const followed = new Set<number>();

/** Call once at startup. */
export function installPageColorSchemeBlock(): void {
  ipcMain.handle('webview:colorScheme', async (event, guestId: unknown, scheme: unknown): Promise<boolean> => {
    if (typeof guestId !== 'number' || !Number.isInteger(guestId)) return false;
    const asked = scheme === 'dark' || scheme === 'light' ? scheme : scheme === null ? null : undefined;
    if (asked === undefined) return false;
    const guest = webContents.fromId(guestId);
    if (!guest || guest.getType() !== 'webview' || guest.hostWebContents !== event.sender) return false;
    if (asked === null) {
      letGoBlock(guest);
      return true;
    }
    wanted.set(guestId, asked);
    if (!followed.has(guestId)) {
      followed.add(guestId);
      followBlock(guest);
    }
    return applyBlock(guest);
  });
}
