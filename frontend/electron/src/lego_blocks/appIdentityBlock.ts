// ⚠ SECURITY-CRITICAL — pinned at launch by appIdentityPinBlock.ts: the two things a rename must never move:
// the data folder (~/Library/Application Support/thinking-space) and the Keychain entry that unlocks every
// saved secret ("thinking-space Safe Storage"). Electron names both after app.getName(), so that stays the
// package's own name for good; the name people see is displayNameBlock() and nothing else
// (docs/reference/APP-IDENTITY.md, docs/contracts/SECURITY.md).

import { app, type App } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

/** Never change this: every install's data folder and Keychain entry are named after it. */
export const INTERNAL_APP_NAME_BLOCK = 'thinking-space';
export const PLATFORM_NAME_BLOCK = 'Thinking Space';

export function pinAppIdentityBlock(app: Pick<App, 'getName' | 'setName' | 'getPath' | 'setPath'> & { commandLine: Pick<App['commandLine'], 'hasSwitch'> }): void {
  if (app.getName() !== INTERNAL_APP_NAME_BLOCK) app.setName(INTERNAL_APP_NAME_BLOCK);
  // A run given a folder of its own keeps it.
  if (app.commandLine.hasSwitch('user-data-dir')) return;
  const pinned = path.join(app.getPath('appData'), INTERNAL_APP_NAME_BLOCK);
  if (app.getPath('userData') !== pinned) app.setPath('userData', pinned);
}

/** The name in a package file: the build writes it there (electron-builder.config.cjs). */
export function readDisplayNameBlock(appPath: string): string {
  try {
    const { appDisplayName } = JSON.parse(fs.readFileSync(path.join(appPath, 'package.json'), 'utf8')) as { appDisplayName?: unknown };
    return typeof appDisplayName === 'string' && appDisplayName ? appDisplayName : PLATFORM_NAME_BLOCK;
  } catch {
    return PLATFORM_NAME_BLOCK;
  }
}

let displayName: string | null = null;

/** This copy's name, for menus and messages. */
export function displayNameBlock(): string {
  displayName ??= app ? readDisplayNameBlock(app.getAppPath()) : PLATFORM_NAME_BLOCK; // no app in a test
  return displayName;
}
