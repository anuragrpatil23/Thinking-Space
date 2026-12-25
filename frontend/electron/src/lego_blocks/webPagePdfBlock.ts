// A public web page as the PDF it would print to. Main opens the page in a hidden window
// and prints it. The window is as shut as a window can be: no preload, no Node, sandboxed,
// JavaScript off, an in-memory session per host (no cookies shared), every request to
// another host cancelled (a redirect too), no navigation away, no popups, no permissions.
// So a page that needs its scripts, or pictures from another host, prints without them.
import { BrowserWindow, session } from 'electron';

const LOAD_TIMEOUT_MS = 90_000;

/** An https page at a public address, on the usual port, with no login in the address. */
export function assertPrintablePageUrlBlock(raw: unknown, assertPublicFetchUrl: (url: string) => string): URL {
  if (typeof raw !== 'string') throw new Error('A web address is required');
  const url = new URL(assertPublicFetchUrl(raw.trim()));
  if (url.protocol !== 'https:' || url.port || url.username || url.password) throw new Error('Only a public https:// page can be printed');
  return url;
}

/** What the page may load: its own host over https, and what is written inside it. */
export function mayPrintedPageLoadBlock(rawUrl: string, host: string): boolean {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'data:' || (url.protocol === 'https:' && url.host === host);
  } catch { return false; }
}

export async function printWebPagePdfBlock(rawUrl: unknown, rawUserAgent: unknown, assertPublicFetchUrl: (url: string) => string): Promise<{ bytesBase64: string }> {
  const url = assertPrintablePageUrlBlock(rawUrl, assertPublicFetchUrl);
  // Some sites ask callers to say who they are (the same check as net:fetchText)
  const userAgent = typeof rawUserAgent === 'string' && /^[\x20-\x7E]{1,200}$/.test(rawUserAgent) ? rawUserAgent : 'Mozilla/5.0 (compatible; ThinkingSpace/1.0)';
  const ses = session.fromPartition(`web-page-print:${url.host}`);
  ses.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !mayPrintedPageLoadBlock(details.url, url.host) }));
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setUserAgent(userAgent);
  const win = new BrowserWindow({
    show: false,
    width: 1100,
    height: 1400,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, javascript: false, webSecurity: true, session: ses, spellcheck: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  // A site's "not found" or "too many requests" is a page too, and loads as well as any other.
  let refused: string | null = null;
  win.webContents.on('did-navigate', (_event, _url, code, words) => { refused = code >= 400 ? `The site answered ${code}${words ? ` (${words})` : ''}` : null; });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      win.loadURL(url.toString(), { userAgent }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('The page took too long to load')), LOAD_TIMEOUT_MS); }),
    ]);
    if (refused) throw new Error(refused);
    const pdf = await win.webContents.printToPDF({ printBackground: true, pageSize: 'Letter', margins: { marginType: 'default' } });
    return { bytesBase64: pdf.toString('base64') };
  } finally {
    clearTimeout(timer);
    win.destroy();
  }
}
