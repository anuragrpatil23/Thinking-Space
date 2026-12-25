// ⚠ SECURITY-CRITICAL — what main fetches or opens for a page, through the guard against private
// addresses (publicFetchUrlBlock).
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { ipcMain, shell } from 'electron';
import { netFetchBytesBlock, netFetchTextBlock } from './netFetchBytesBlock';
import { assertPublicFetchUrlBlock } from './publicFetchUrlBlock';

export function registerNetworkIpcBlock(): void {
  // -- Open external URL in default browser --
  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) {
      throw new Error('openExternal requires an http/https URL.');
    }
    await shell.openExternal(url.trim());
  });

  // -- Generic HTTP GET (for renderer-side fetch requests blocked by CSP); a feed or a page as text --
  ipcMain.handle('net:fetchText', async (_event, url: unknown, options?: { userAgent?: string }) => netFetchTextBlock(url, options, { assertPublicFetchUrl: assertPublicFetchUrlBlock }));

  // Fetch binary bytes from an https URL — used to bypass renderer CORS for
  // resources like the parqet logo CDN that don't send Access-Control headers.
  ipcMain.handle('net:fetchBytes', async (_event, url: unknown, options?: { userAgent?: string }) => netFetchBytesBlock(url, options, { assertPublicFetchUrl: assertPublicFetchUrlBlock }));
}
