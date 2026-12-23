import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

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

export function readSourceConfigBlock(): SourceConfigBlock {
  const filePath = getConfigPathBlock();
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    if (!raw.trim()) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<SourceConfigBlock>;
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
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function writeSourceConfigBlock(config: Partial<SourceConfigBlock>): SourceConfigBlock {
  const current = readSourceConfigBlock();
  const next: SourceConfigBlock = { ...current, ...config };
  const filePath = getConfigPathBlock();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(next, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tempPath, filePath);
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
