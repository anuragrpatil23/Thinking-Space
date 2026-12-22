import { app } from 'electron';
import { existsSync } from 'fs';
import { join } from 'path';

/** The picture for the Dock and the menu bar icon. */
export function resolveAppIconPathBlock(): string {
  const iconFileName = process.platform === 'win32' ? 'appIcon.ico' : 'appIcon.png';
  const candidates = [
    // This copy's own icon, when the build was given one (electron-builder.config.cjs).
    join(process.resourcesPath, 'app-icon.png'),
    join(app.getAppPath(), 'assets', iconFileName),
    join(process.resourcesPath, 'assets', iconFileName),
    join(process.cwd(), 'assets', iconFileName),
    join(process.cwd(), 'electron', 'assets', iconFileName),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return candidates[0];
}
