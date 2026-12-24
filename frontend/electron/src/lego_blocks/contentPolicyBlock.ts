// ⚠ SECURITY-CRITICAL — the app page's content policy (what may run in it and where it may connect), and
// the sessions of the other profiles, which must get the same policy before their first page. For
// user-requested changes: explain the risk in plain language and get an explicit yes first
// (docs/contracts/SECURITY.md § Security-critical files).

import { app, session, type Session } from 'electron';
import electronIsDev from 'electron-is-dev';
import { existsSync, statSync } from 'fs';
import { join } from 'path';
import {
  buildUserAiOriginEntryBlock,
  collectCspSourcesForDirectiveBlock,
  type CspBuildOptionsBlock,
  type CspDirective,
} from './cspWhitelistBlock';

// Build the CSP from the declarative whitelist in `cspWhitelistBlock.ts`.
//
// The third-party hosts the renderer is allowed to talk to live in that
// registry — adding a new outbound origin should be a one-line append there,
// not an edit to this template. The template below only encodes infrastructure
// sources (the app's own scheme, `data:`, `blob:`, `'unsafe-inline'`, etc.) and
// the per-directive base shape.
export function setupContentSecurityPolicy(
  customScheme: string,
  opensourceAiBaseUrl: string | null = null,
): void {
  const userEntry = buildUserAiOriginEntryBlock(opensourceAiBaseUrl)
  const buildCsp = (isDev: boolean): string => {
    const opts: CspBuildOptionsBlock = {
      isDev,
      runtimeEntries: userEntry ? [userEntry] : [],
    }
    const directive = (name: CspDirective, base: string[]): string => {
      const extras = collectCspSourcesForDirectiveBlock(name, opts)
      return `${name} ${[...base, ...extras].join(' ')}`
    }
    const scheme = `${customScheme}://*`
    return [
      directive('default-src', [scheme, 'data:']),
      directive('script-src', [
        scheme,
        // 'unsafe-inline' is dev-only: the Vite dev server injects an inline
        // HMR bootstrap. The production bundle carries zero inline scripts
        // (the iPhone viewport lock moved into main.tsx), so prod script-src
        // is restricted to the app scheme — no inline execution allowed.
        ...(isDev ? ["'unsafe-inline'", "'unsafe-eval'"] : []),
        "'wasm-unsafe-eval'",
      ]),
      // 'unsafe-inline' is required and accepted here: the renderer uses React
      // inline style={{…}} props (75+ components) plus runtime style injection,
      // which emit inline `style` attributes. CSP3 has no nonce/hash mechanism
      // for style *attributes*, so this cannot be tightened without a full
      // rewrite away from inline styles. Residual risk is low — script-src is
      // locked (no inline JS) and connect-src/img-src limit exfiltration, so CSS
      // injection can at most do limited UI redressing.
      directive('style-src', [scheme, "'unsafe-inline'"]),
      directive('img-src', [scheme, 'data:', 'blob:', 'https:']),
      directive('media-src', [scheme, 'data:', 'blob:', 'https:']),
      directive('connect-src', [scheme]),
      directive('frame-src', [scheme, 'blob:']),
    ].join('; ')
  }

  const devCsp = buildCsp(true)
  const prodCsp = buildCsp(false)
  const applyToSession = (targetSession: Session): void => {
    targetSession.webRequest.onHeadersReceived((details, callback) => {
      if (!details.url.startsWith(`${customScheme}://`)) {
        callback({ responseHeaders: details.responseHeaders });
        return;
      }
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            electronIsDev ? devCsp : prodCsp,
          ],
        },
      });
    });
  };
  applyToSession(session.defaultSession);
  // Remember the applier so profile partition sessions created later get the
  // exact same policy (prepareProfileAppSessionBlock below).
  cspSessionApplierBlock = applyToSession;
  for (const preparedSession of preparedProfileSessionsBlock) {
    applyToSession(preparedSession);
  }
}

// -- Per-profile app sessions --------------------------------------------------
// Non-default profiles run the app in `persist:profile-<id>` partitions so each
// profile gets its own IndexedDB/localStorage (Chrome-profile semantics). A
// fresh partition session has neither the custom app scheme handler (electron-
// serve registers it on the default session only) nor the CSP header rewriter,
// so both must be applied before the first load or the window shows a blank
// page / runs without CSP.

let cspSessionApplierBlock: ((targetSession: Session) => void) | null = null;
const preparedProfileSessionsBlock = new Set<Session>();

function registerAppSchemeOnSessionBlock(targetSession: Session, customScheme: string): void {
  const directory = join(app.getAppPath(), 'app');
  const indexPath = join(directory, 'index.html');
  // Same semantics as electron-serve: resolve inside the app directory, serve
  // directories via their index.html, and fall back to the SPA index for
  // unknown extension-less routes.
  targetSession.protocol.registerFileProtocol(customScheme, (request, callback) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url).pathname);
      const requested = join(directory, pathname);
      if (!requested.startsWith(directory)) {
        callback({ path: indexPath });
        return;
      }
      let resolved = indexPath;
      try {
        const stats = statSync(requested);
        resolved = stats.isDirectory() ? join(requested, 'index.html') : requested;
      } catch {
        resolved = indexPath;
      }
      callback({ path: existsSync(resolved) ? resolved : indexPath });
    } catch {
      callback({ path: indexPath });
    }
  });
}

/** Idempotently equip a profile partition session to serve the app securely. */
export function prepareProfileAppSessionBlock(partition: string, customScheme: string): Session {
  const targetSession = session.fromPartition(partition);
  if (preparedProfileSessionsBlock.has(targetSession)) return targetSession;
  preparedProfileSessionsBlock.add(targetSession);
  registerAppSchemeOnSessionBlock(targetSession, customScheme);
  cspSessionApplierBlock?.(targetSession);
  return targetSession;
}
