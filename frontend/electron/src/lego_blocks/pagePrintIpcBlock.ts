// The calls that open a page in a shut, hidden window: a public web page printed
// to PDF (webPagePdfBlock.ts), and a page the app made, printed or run once for
// its pictures (exportedPageBlock.ts).
import { ipcMain } from 'electron';
import { printExportedPageBlock, takeExportedPageStillsBlock } from './exportedPageBlock';
import { printWebPagePdfBlock } from './webPagePdfBlock';

export function registerPagePrintIpcBlock(assertPublicFetchUrl: (url: string) => string): void {
  ipcMain.handle('net:webPagePdf', async (_event, url: unknown, options?: { userAgent?: string }) => printWebPagePdfBlock(url, options?.userAgent, assertPublicFetchUrl));
  ipcMain.handle('exportedPage:pdf', async (_event, html: unknown) => printExportedPageBlock(html));
  ipcMain.handle('exportedPage:stills', async (_event, html: unknown, width: unknown, height: unknown) => takeExportedPageStillsBlock(html, width, height));
}
