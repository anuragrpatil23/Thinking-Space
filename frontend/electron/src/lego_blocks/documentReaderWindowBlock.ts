// The document reader: a hidden window that turns a PDF, spreadsheet or zip
// into plain data for a personal tab (2026-12-18).
//
// Reading a file someone else made means running a parser on bytes we do not
// trust. That never happens in main, which has Node and the vault: it happens
// in this window, which is as shut as the SEC filing printer's
// (secFilingPdfBlock.ts) — Chromium's sandbox, no Node, no preload, its own
// in-memory session, every request outside its own page cancelled, no
// navigation, no popups, no permissions. The page (frontend/document-reader.html,
// src/documentReaderMain.ts) is the app's own code; it can reach only its own
// files and the one document handed to it, by a one-time token.
//
// Saved passwords are handed to the page with the request and go no further:
// the answer names the label of the one that worked. The renderer never sees one.
import { randomUUID } from 'crypto';
import { BrowserWindow, net, session, type Session } from 'electron';
import { existsSync, realpathSync, statSync } from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'url';
import type { DocumentPasswordBlock } from './tabDocumentPasswordStoreBlock';

/** `pdf-unlock` answers with the PDF's unlocked bytes and the label that worked, never a password. */
export type DocumentReaderKindBlock = 'pdf' | 'sheet' | 'zip' | 'pdf-unlock';

const PARTITION = 'document-reader';
const HOST = 'reader';
const PAGE = 'document-reader.html';
const READ_TIMEOUT_MS = 120_000;
const IDLE_CLOSE_MS = 60_000;
/** The page's own files: the page, its scripts (assets/), and pdf.js's character maps. */
const SERVED = [/^\/document-reader\.html$/, /^\/assets\/[\w.-]+\.(m?js|css|wasm)$/, /^\/pdfjs\/cmaps\/[\w.-]+\.bcmap$/];
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.bcmap': 'application/octet-stream' };

interface ReaderState {
  scheme: string;
  appDir: string;
  ses: Session | null;
  window: BrowserWindow | null;
  loading: Promise<BrowserWindow> | null;
  idle: NodeJS.Timeout | null;
  queue: Promise<unknown>;
  documents: Map<string, Uint8Array>;
}

/** Whether a request from the reader's page is one it may make. */
export function isDocumentReaderRequestAllowedBlock(scheme: string, rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== `${scheme}:` || url.hostname !== HOST) return false;
  return url.pathname.startsWith('/__document/') || SERVED.some((pattern) => pattern.test(url.pathname));
}

async function servePageFile(appDir: string, pathname: string): Promise<Response> {
  if (!SERVED.some((pattern) => pattern.test(pathname))) return new Response('Not found', { status: 404 });
  const target = path.resolve(appDir, `.${pathname}`);
  try {
    const real = realpathSync(target);
    const rel = path.relative(appDir, real);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !statSync(real).isFile()) return new Response('Not found', { status: 404 });
    const type = TYPES[path.extname(real).toLowerCase()] ?? 'application/octet-stream';
    const file = await net.fetch(pathToFileURL(real).toString());
    return new Response(file.body, { status: file.status, headers: { 'content-type': type } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

export function createDocumentReaderBlock(scheme: string, appDir: string) {
  const state: ReaderState = { scheme, appDir: realpathSyncSafe(appDir), ses: null, window: null, loading: null, idle: null, queue: Promise.resolve(), documents: new Map() };

  function prepareSession(): Session {
    if (state.ses) return state.ses;
    const ses = session.fromPartition(PARTITION, { cache: false });
    ses.protocol.handle(scheme, async (request) => {
      const url = new URL(request.url);
      if (url.hostname !== HOST) return new Response('Not found', { status: 404 });
      if (url.pathname.startsWith('/__document/')) {
        const token = decodeURIComponent(url.pathname.slice('/__document/'.length));
        const bytes = state.documents.get(token);
        state.documents.delete(token); // one use
        if (!bytes) return new Response('Not found', { status: 404 });
        return new Response(bytes.slice().buffer as ArrayBuffer, { headers: { 'content-type': 'application/octet-stream' } });
      }
      return servePageFile(state.appDir, url.pathname);
    });
    ses.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !isDocumentReaderRequestAllowedBlock(scheme, details.url) }));
    ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
    state.ses = ses;
    return ses;
  }

  function close(): void {
    if (state.idle) clearTimeout(state.idle);
    state.idle = null;
    const window = state.window;
    state.window = null;
    state.loading = null;
    if (window && !window.isDestroyed()) window.destroy();
  }

  async function open(): Promise<BrowserWindow> {
    if (state.window && !state.window.isDestroyed()) return state.window;
    if (state.loading) return state.loading;
    if (!existsSync(path.join(state.appDir, PAGE))) throw new Error('[unreadable] This build of the app has no document reader.');
    state.loading = (async () => {
      const window = new BrowserWindow({
        show: false,
        width: 400,
        height: 300,
        webPreferences: {
          sandbox: true,
          nodeIntegration: false,
          contextIsolation: true,
          webSecurity: true,
          spellcheck: false,
          devTools: false,
          backgroundThrottling: false,
          session: prepareSession(),
        },
      });
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      window.webContents.on('will-navigate', (event) => event.preventDefault());
      window.webContents.on('render-process-gone', () => close());
      await window.loadURL(`${scheme}://${HOST}/${PAGE}`);
      state.window = window;
      return window;
    })();
    try {
      return await state.loading;
    } catch (error) {
      close();
      throw new Error(`[unreadable] The document reader could not start: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async function readOnce(kind: DocumentReaderKindBlock, bytes: Uint8Array, passwords: DocumentPasswordBlock[]): Promise<unknown> {
    if (state.idle) clearTimeout(state.idle);
    const window = await open();
    const token = randomUUID();
    state.documents.set(token, bytes);
    let timer: NodeJS.Timeout | null = null;
    try {
      const request = JSON.stringify({ kind, token, passwords });
      const answer = await Promise.race([
        window.webContents.executeJavaScript(`window.readDocument(${request})`, true) as Promise<{ result?: unknown; error?: string }>,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            close();
            reject(new Error('[unreadable] Reading this document took too long.'));
          }, READ_TIMEOUT_MS);
        }),
      ]);
      if (answer && typeof answer.error === 'string') throw new Error(answer.error);
      if (!answer || !('result' in answer)) throw new Error('[unreadable] The document reader gave no answer.');
      return answer.result;
    } finally {
      if (timer) clearTimeout(timer);
      state.documents.delete(token);
      // One-shot, not periodic: the window goes away a minute after the last read.
      if (state.idle) clearTimeout(state.idle);
      state.idle = setTimeout(close, IDLE_CLOSE_MS);
    }
  }

  return {
    /** Read one document. Reads run one at a time. */
    read(kind: DocumentReaderKindBlock, bytes: Uint8Array, passwords: DocumentPasswordBlock[]): Promise<unknown> {
      const next = state.queue.then(() => readOnce(kind, bytes, passwords), () => readOnce(kind, bytes, passwords));
      state.queue = next.catch(() => undefined);
      return next;
    },
    close,
  };
}

function realpathSyncSafe(dir: string): string {
  try {
    return realpathSync(dir);
  } catch {
    return dir;
  }
}
