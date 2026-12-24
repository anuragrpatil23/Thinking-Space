// ⚠ SECURITY-CRITICAL — loads a library from outside the app: Widevine, only out of the Google Chrome that is
// installed in one of two fixed folders. For user-requested changes: explain the risk in plain language and
// get an explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { app } from 'electron';
import electronIsDev from 'electron-is-dev';
import * as fs from 'fs';
import * as path from 'path';

/** Registers Widevine CDM from the system Chrome installation so that DRM-protected audio
 *  (Spotify, etc.) plays in <webview> tags. Must be called before app.whenReady(). */
export function registerSystemWidevineCdmBlock(): void {
  if (process.platform !== 'darwin') return;
  try {
    // Try both arch names Chrome has used across versions
    const archCandidates = process.arch === 'arm64'
      ? ['mac_arm64', 'mac_x64']   // try native first, Intel fallback
      : ['mac_x64', 'mac_arm64'];

    // Chrome may be installed in multiple locations
    const chromeCandidates = [
      '/Applications/Google Chrome.app',
      `${process.env.HOME}/Applications/Google Chrome.app`,
    ].filter(p => fs.existsSync(p));

    for (const chromeApp of chromeCandidates) {
      const versionsDirCandidates = [
        // Current Chrome layout on macOS.
        path.join(chromeApp, 'Contents', 'Frameworks', 'Google Chrome Framework.framework', 'Versions'),
        // Older layout kept as a fallback.
        path.join(chromeApp, 'Contents', 'Versions'),
      ].filter(dir => fs.existsSync(dir));

      for (const versionsDir of versionsDirCandidates) {
        const versions = fs.readdirSync(versionsDir)
          .filter(v => /^\d+\./.test(v))
          .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

        for (const ver of versions) {
          const widevineRootCandidates = [
            path.join(versionsDir, ver, 'Libraries', 'WidevineCdm'),
            path.join(versionsDir, ver, 'Google Chrome Framework.framework', 'Libraries', 'WidevineCdm'),
          ].filter(dir => fs.existsSync(dir));

          for (const widevineRoot of widevineRootCandidates) {
            for (const arch of archCandidates) {
              const cdmLib = path.join(
                widevineRoot,
                '_platform_specific',
                arch,
                'libwidevinecdm.dylib',
              );
              if (!fs.existsSync(cdmLib)) continue;

              let cdmVersion = ver;
              try {
                const manifest = JSON.parse(
                  fs.readFileSync(path.join(widevineRoot, 'manifest.json'), 'utf-8'),
                ) as { version?: string };
                if (typeof manifest.version === 'string') cdmVersion = manifest.version;
              } catch {
                /* use Chrome version as fallback */
              }

              app.commandLine.appendSwitch('widevine-cdm-path', cdmLib);
              app.commandLine.appendSwitch('widevine-cdm-version', cdmVersion);
              if (electronIsDev) console.log(`[widevine] loaded ${cdmLib} v${cdmVersion}`);
              return; // found — stop searching
            }
          }
        }
      }
    }
    if (electronIsDev) console.log('[widevine] Chrome not found — Widevine unavailable');
  } catch (e) {
    if (electronIsDev) console.warn('[widevine] search failed:', e);
  }
}
