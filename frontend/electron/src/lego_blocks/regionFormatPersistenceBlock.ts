import { app, ipcMain } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

// The region the person chose for dates and numbers (Settings → Appearance), mirrored from the renderer
// so main can hand it to Chromium at launch (`--lang`): the system date pickers follow only the
// language the app started with. The renderer keeps the choice; this is a write-through copy.

const RELATIVE_PATH = path.join('state', 'region-format.json');
const LOCALE_PATTERN = /^[a-z]{2,3}(-[A-Z]{2})?$/;

const filePath = () => path.join(app.getPath('userData'), RELATIVE_PATH);

/** A locale such as "en-IN", or null for the device's own. Anything else reads as null. */
export function normalizeRegionFormatBlock(value: unknown): string | null {
  return typeof value === 'string' && LOCALE_PATTERN.test(value) ? value : null;
}

export function readPersistedRegionFormatBlock(): string | null {
  try {
    return normalizeRegionFormatBlock((JSON.parse(fs.readFileSync(filePath(), 'utf-8')) as { locale?: unknown }).locale);
  } catch {
    return null;
  }
}

export function writePersistedRegionFormatBlock(locale: string | null): void {
  const target = filePath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify({ locale: normalizeRegionFormatBlock(locale) }, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(temp, target);
}

/**
 * Before app.whenReady(): start Chromium in the chosen region (`--lang`, so date pickers and the
 * default formats follow it), and take the renderer's write-through.
 */
export function setupRegionFormatBlock(): void {
  const locale = readPersistedRegionFormatBlock();
  if (locale) app.commandLine.appendSwitch('lang', locale);
  ipcMain.handle('region-format:setPersisted', async (_event, value: unknown) => {
    if (value !== null && normalizeRegionFormatBlock(value) === null) throw new Error('Region format must be a locale such as en-IN, or null.');
    writePersistedRegionFormatBlock(value as string | null);
  });
}
