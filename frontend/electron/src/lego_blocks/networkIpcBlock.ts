// ⚠ SECURITY-CRITICAL — what main fetches or opens for a page. Google goes through its list of hosts
// (googleRequestBlock), everything else through the guard against private addresses (publicFetchUrlBlock).
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { ipcMain, shell } from 'electron';
import { netFetchBytesBlock, netFetchTextBlock } from './netFetchBytesBlock';
import { assertPublicFetchUrlBlock } from './publicFetchUrlBlock';
import * as https from 'https';
import { requestGoogleTextOverHttpsBlock } from './googleRequestBlock';

export function registerNetworkIpcBlock(): void {
  // -- Open external URL in default browser --
  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) {
      throw new Error('openExternal requires an http/https URL.');
    }
    await shell.openExternal(url.trim());
  });

  ipcMain.handle('google:oauth:request', async (
    _event,
    payload: {
      method: 'GET' | 'POST' | 'PUT'
      url: string
      headers?: Record<string, string>
      body?: string
    },
  ) => {
    if (!payload || typeof payload !== 'object') {
      throw new Error('google oauth payload must be an object.');
    }
    const method = payload.method === 'PUT'
      ? 'PUT'
      : payload.method === 'POST'
        ? 'POST'
        : 'GET';
    const url = typeof payload.url === 'string' ? payload.url.trim() : '';
    if (!/^https?:\/\//i.test(url)) {
      throw new Error('google oauth payload requires an http/https URL.');
    }
    const headers = payload.headers && typeof payload.headers === 'object' ? payload.headers : {};
    const body = typeof payload.body === 'string' ? payload.body : '';
    const response = await requestGoogleTextOverHttpsBlock(method, url, headers, body);
    return {
      status: response.status,
      body: response.body,
    };
  });

  // -- Generic HTTP GET (for renderer-side fetch requests blocked by CSP); a feed or a page as text --
  ipcMain.handle('net:fetchText', async (_event, url: unknown, options?: { userAgent?: string }) => netFetchTextBlock(url, options, { assertPublicFetchUrl: assertPublicFetchUrlBlock }));

  // Fetch binary bytes from an https URL — used to bypass renderer CORS for
  // resources like the parqet logo CDN that don't send Access-Control headers.
  ipcMain.handle('net:fetchBytes', async (_event, url: unknown, options?: { userAgent?: string }) => netFetchBytesBlock(url, options, { assertPublicFetchUrl: assertPublicFetchUrlBlock }));
}
