// ⚠ SECURITY-CRITICAL — where the app's windows may go, what they may open, and what a page
// inside a <webview> is given. The app window carries the bridge to the vault, so another site
// must never load in it, and nothing it opens may carry the bridge. For user-requested changes:
// explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
import { dialog, shell, type BrowserWindow, type Session, type WebPreferences } from 'electron';
import { fileURLToPath } from 'url';
import { isStrayAppNavigationBlock } from './appNavigationGuardBlock';
import { isAppPageUrlBlock, type AppPageBlock } from './appPageOnlyIpcBlock';

/** What every window and page that is not the app itself runs with. */
export const SHUT_WEB_PREFERENCES_BLOCK = { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true } as const;

const DIRECT = new Set(['http:', 'https:', 'mailto:', 'tel:', 'obsidian:']);
const NEVER = new Set(['javascript:', 'data:', 'blob:', 'about:', 'chrome:', 'devtools:', 'view-source:', 'filesystem:']);
/** Kinds of link the person said yes to since the app started. */
const agreed = new Set<string>();

/**
 * Opens a link outside the app. A web, mail or Obsidian link opens at once. A file is shown in
 * Finder, never opened: opening one can run it. A link of another app (`zotero:`, `shortcuts:`)
 * can make that app do things, so the person is asked the first time for each kind.
 */
export async function openOutsideBlock(url: string): Promise<void> {
  let link: URL;
  try { link = new URL(url); } catch { return; }
  if (NEVER.has(link.protocol)) return;
  if (link.protocol === 'file:') {
    try { shell.showItemInFolder(fileURLToPath(link)); } catch { /* a file on another computer */ }
    return;
  }
  if (!DIRECT.has(link.protocol) && !agreed.has(link.protocol)) {
    const { response } = await dialog.showMessageBox({
      type: 'question',
      message: `Open a “${link.protocol}” link in another app?`,
      detail: `${url.slice(0, 300)}\n\nThe app that opens it may act on it. Until Thinking Space is next opened, you will not be asked again for this kind of link.`,
      buttons: ['Open', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
    });
    if (response !== 0) return;
    agreed.add(link.protocol);
  }
  await shell.openExternal(url).catch(() => undefined);
}

/** A Google sign-in window opens inside the app, so that it can answer the page that opened it. */
function isTrustedPopupUrl(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && (hostname === 'google.com' || hostname.endsWith('.google.com') || hostname.endsWith('.googleusercontent.com'));
  } catch {
    return false;
  }
}

/** Keeps an app window on the app's own document, and the bridge out of anything it opens. */
export function guardAppWindowBlock(window: BrowserWindow, app: () => AppPageBlock): void {
  const contents = window.webContents;
  contents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(`${app().scheme}://`) || isTrustedPopupUrl(url)) {
      return { action: 'allow', overrideBrowserWindowOptions: { webPreferences: { ...SHUT_WEB_PREFERENCES_BLOCK, webviewTag: false, preload: undefined } } };
    }
    void openOutsideBlock(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, nextUrl) => {
    const current = contents.getURL();
    if (isAppPageUrlBlock(current, app()) && isAppPageUrlBlock(nextUrl, app())
      && new URL(current).host === new URL(nextUrl).host
      && !isStrayAppNavigationBlock(current, nextUrl, app().scheme)) return;
    event.preventDefault();
    // A link to somewhere else opens there; another document of the app's own scheme opens nowhere
    if (!nextUrl.startsWith(`${app().scheme}://`)) void openOutsideBlock(nextUrl);
  });
  contents.on('will-attach-webview', (event, preferences, params) => {
    if (!shutWebviewBlock(preferences, params)) event.preventDefault();
  });
}

/** Sets what a webview runs with, whatever its tag asked for. False when it may not load at all:
 *  it would share the app's own storage, or show a file of this computer. */
export function shutWebviewBlock(preferences: WebPreferences & { preloadURL?: string }, params: Record<string, string>): boolean {
  delete preferences.preload;
  delete preferences.preloadURL;
  Object.assign(preferences, SHUT_WEB_PREFERENCES_BLOCK, { nodeIntegrationInSubFrames: false, nodeIntegrationInWorker: false, allowRunningInsecureContent: false });
  // No name means the default session, the app's own; `persist:profile-…` is another profile's app
  return !/^\s*(persist:)?(\s*$|profile-)/i.test(params.partition ?? '') && !/^\s*file:/i.test(params.src ?? '');
}

const withoutFiles = new WeakSet<Session>();

/** No page of this session can load a file of this computer, however it is sent there. */
export function refuseFilesInSessionBlock(target: Session): void {
  if (withoutFiles.has(target)) return;
  withoutFiles.add(target);
  target.protocol.handle('file', () => new Response('Not available', { status: 403 }));
}
