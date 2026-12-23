// A page the app has made for a file to give away (a textbook, say), opened in a
// hidden window for one of two jobs: to be printed to PDF, or to take still
// pictures of a drawing by running it. The window is as shut as the web page
// printer's (webPagePdfBlock.ts): no preload, no Node, sandboxed, its own
// in-memory session, every request but the page itself cancelled, no navigation,
// no popups, no permissions. Printing runs no script. Taking pictures has to,
// since a drawing is a script; it runs in a session of its own, reaches nothing,
// and what it answers is data the caller checks. No path comes from the page or
// goes back to it: the page waits in a private temporary folder, gone when done.
import { BrowserWindow, session } from 'electron';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';

const MAX_HTML_LENGTH = 300 * 1024 * 1024;
const TIMEOUT_MS = { print: 180_000, stills: 90_000 };

export function assertExportedHtmlBlock(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('A page to export is required');
  if (raw.length > MAX_HTML_LENGTH) throw new Error('This page is too large to export');
  return raw;
}

/** What the window may load: its own page, and what is written inside it. */
export function mayExportedPageLoadBlock(rawUrl: string, pageUrl: string): boolean {
  if (/^(data|blob|about):/i.test(rawUrl)) return true;
  return rawUrl.replace(/#.*$/, '') === pageUrl;
}

const sizeOf = (raw: unknown, fallback: number): number =>
  typeof raw === 'number' && Number.isFinite(raw) ? Math.min(2400, Math.max(200, Math.round(raw))) : fallback;

async function withPage<T>(job: 'print' | 'stills', html: string, width: number, height: number, use: (window: BrowserWindow) => Promise<T>): Promise<T> {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'thinking-space-export-'));
  let window: BrowserWindow | null = null;
  let timer: NodeJS.Timeout | undefined;
  try {
    const file = path.join(await fs.realpath(folder), 'page.html');
    await fs.writeFile(file, html, { encoding: 'utf8', mode: 0o600 });
    const pageUrl = pathToFileURL(file).toString();
    const ses = session.fromPartition(`exported-page:${randomUUID()}`, { cache: false });
    ses.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !mayExportedPageLoadBlock(details.url, pageUrl) }));
    ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
    const win = new BrowserWindow({
      show: false,
      width,
      height,
      useContentSize: true,
      webPreferences: {
        nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, spellcheck: false, devTools: false,
        javascript: job === 'stills', backgroundThrottling: false, session: ses,
      },
    });
    window = win;
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    return await Promise.race([
      win.loadURL(pageUrl).then(() => use(win)),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('The page took too long')), TIMEOUT_MS[job]); }),
    ]);
  } finally {
    clearTimeout(timer);
    if (window && !window.isDestroyed()) window.destroy();
    await fs.rm(folder, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** The page as a PDF: the page's own paper size, a page number at the foot, its headings as the outline. */
export async function printExportedPageBlock(rawHtml: unknown): Promise<{ bytesBase64: string }> {
  const html = assertExportedHtmlBlock(rawHtml);
  return withPage('print', html, 1000, 1400, async (window) => {
    const pdf = await window.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%;text-align:center;font:8pt -apple-system,sans-serif;color:#77777c"><span class="pageNumber"></span></div>',
      generateTaggedPDF: true,
      generateDocumentOutline: true,
    });
    return { bytesBase64: pdf.toString('base64') };
  });
}

/** The pictures a page takes of itself: it leaves them as the promise `window.__stills`. */
export async function takeExportedPageStillsBlock(rawHtml: unknown, width: unknown, height: unknown): Promise<unknown> {
  const html = assertExportedHtmlBlock(rawHtml);
  return withPage('stills', html, sizeOf(width, 1080), sizeOf(height, 760), (window) => window.webContents.executeJavaScript('window.__stills') as Promise<unknown>);
}
