import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { atomicWriteFileSyncBlock } from './atomicWriteBlock';
import { readJsonToChangeSyncBlock } from './jsonFileBlock';

export type SourceModeBlock = 'live-source' | 'locked';

export interface SourceConfigBlock {
  mode: SourceModeBlock;
  sourcePath: string | null;
  vitePort: number;
}

const DEFAULT_CONFIG: SourceConfigBlock = {
  mode: 'locked',
  sourcePath: null,
  vitePort: 5173,
};

function getConfigPathBlock(): string {
  return path.join(app.getPath('userData'), 'state', 'source-config.json');
}

function cleanConfigBlock(value: unknown): SourceConfigBlock {
  const parsed = (value && typeof value === 'object' ? value : {}) as Partial<SourceConfigBlock>;
  return {
    mode: parsed.mode === 'live-source' ? 'live-source' : 'locked',
    sourcePath:
      typeof parsed.sourcePath === 'string' && parsed.sourcePath.trim()
        ? parsed.sourcePath.trim()
        : null,
    vitePort:
      typeof parsed.vitePort === 'number' && parsed.vitePort > 0
        ? parsed.vitePort
        : 5173,
  };
}

export function readSourceConfigBlock(): SourceConfigBlock {
  try {
    return cleanConfigBlock(JSON.parse(fs.readFileSync(getConfigPathBlock(), 'utf-8')));
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function writeSourceConfigBlock(config: Partial<SourceConfigBlock>): SourceConfigBlock {
  const filePath = getConfigPathBlock();
  const next: SourceConfigBlock = { ...cleanConfigBlock(readJsonToChangeSyncBlock(filePath)), ...config };
  atomicWriteFileSyncBlock(filePath, JSON.stringify(next, null, 2), 0o600);
  return next;
}

/** What a page may change here: the mode, a port, and a folder only when it is one of `allowed` (the
 *  one in use, or the one just picked in the source folder's own dialog). Anything else is refused or dropped. */
export function checkSourceConfigBlock(config: unknown, allowed: Array<string | null>): Partial<SourceConfigBlock> {
  const { mode, sourcePath, vitePort } = (config && typeof config === 'object' ? config : {}) as Record<string, unknown>;
  const next: Partial<SourceConfigBlock> = {};
  if (mode === 'live-source' || mode === 'locked') next.mode = mode;
  if (typeof vitePort === 'number' && Number.isInteger(vitePort) && vitePort >= 1024 && vitePort <= 65535) next.vitePort = vitePort;
  if (sourcePath === null || sourcePath === '') next.sourcePath = null;
  else if (sourcePath !== undefined) {
    const known = typeof sourcePath === 'string' && allowed.find(folder => folder !== null && path.resolve(folder) === path.resolve(sourcePath.trim()));
    if (!known) throw new Error('Choose the source folder with the folder picker.');
    next.sourcePath = known;
  }
  return next;
}
