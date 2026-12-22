// ⚠ SECURITY-CRITICAL — what the app hands an engine (enginesBlock.ts): encrypted
// storage, running a program, the linked code folders and the saved GitHub token. None
// of it is reachable by a page except through a call an engine chose to offer. For
// user-requested changes: explain the risk in plain language and get an explicit yes
// first (docs/contracts/SECURITY.md § Security-critical files).
import { app, safeStorage } from 'electron';
import { execFile } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { resolveChildCwdBlock } from './childProcessCwdBlock';
import { createEnginePaceBlock } from './enginePaceBlock';
import type { EngineEntryBlock } from './enginesBlock';
import type { EngineCodeFolderBlock, EngineRunOptionsBlock, EngineRunResultBlock, EngineSecureStoreBlock, EngineToolsBlock } from './engineTypesBlock';

const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** The app's own stores in the same folder (GitHub, the tabs' keys, mail and document passwords). */
const APP_STORES = /^(github|tab|engine)-/;

/** The file a store is kept in. A personal tab's names carry its id, so two tabs never share one. */
export function engineStoreFileBlock(entry: Pick<EngineEntryBlock, 'id' | 'asks'>, name: string): string {
  if (!NAME.test(name)) throw new Error('A store name is lowercase letters, digits and dashes.');
  if (entry.asks) return `engine-${entry.id}-${name}.v1.json`;
  if (APP_STORES.test(name)) throw new Error('That store belongs to the app.');
  return `${name}.v1.json`;
}

/** One encrypted JSON value in userData/secure-storage, written whole or not at all, readable by this user only. */
function secureStoreBlock<T>(fileName: string): EngineSecureStoreBlock<T> {
  const file = () => path.join(app.getPath('userData'), 'secure-storage', fileName);
  const available = () => safeStorage.isEncryptionAvailable();
  return {
    available,
    async read() {
      if (!available()) return null;
      let raw: string;
      try {
        raw = await fs.readFile(file(), 'utf-8');
      } catch (error) {
        // A disk error must not look like "nothing saved": the next save would replace what is there
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
      try {
        const { version, ciphertextBase64 } = JSON.parse(raw) as { version?: unknown; ciphertextBase64?: unknown };
        if (version !== 1 || typeof ciphertextBase64 !== 'string') return null;
        return JSON.parse(safeStorage.decryptString(Buffer.from(ciphertextBase64, 'base64'))) as T;
      } catch (error) {
        // Encrypted under a key this app no longer has: the next save replaces it
        console.warn(`[engines] ${fileName} is unreadable, treated as empty:`, error instanceof Error ? error.name : 'unknown');
        return null;
      }
    },
    async write(value) {
      if (!available()) throw new Error('Secure storage is unavailable on this device.');
      const ciphertextBase64 = safeStorage.encryptString(JSON.stringify(value)).toString('base64');
      await fs.mkdir(path.dirname(file()), { recursive: true });
      const temp = `${file()}.${process.pid}.tmp`;
      await fs.writeFile(temp, JSON.stringify({ version: 1, ciphertextBase64 }), { encoding: 'utf-8', mode: 0o600 });
      await fs.rename(temp, file());
    },
    clear: () => fs.rm(file(), { force: true }),
  };
}

function runBlock(file: string, args: string[], { timeoutMs, env }: EngineRunOptionsBlock): Promise<EngineRunResultBlock> {
  const home = process.env.HOME ?? os.homedir();
  // An app opened from Finder has almost nothing on its PATH
  const extra = process.platform === 'win32' ? [] : ['/usr/bin', '/bin', '/usr/local/bin', '/opt/homebrew/bin', path.join(home, '.local', 'bin')];
  const PATH = [...extra, process.env.PATH ?? ''].filter(Boolean).join(path.delimiter);
  return new Promise((resolve) => {
    execFile(file, args, { cwd: resolveChildCwdBlock(), env: { ...process.env, PATH, ...env }, timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => {
      const code = (error as { code?: unknown } | null)?.code;
      resolve({
        code: error ? (typeof code === 'number' ? code : -1) : 0,
        stdout: String(stdout ?? ''),
        stderr: String(stderr || (error ? error.message : '')),
      });
    });
  });
}

export function createEngineToolsBlock(entry: EngineEntryBlock, services: {
  codeFolders: () => Promise<EngineCodeFolderBlock[]>;
  githubToken: () => Promise<string | null>;
}): EngineToolsBlock {
  return {
    secureStore: name => secureStoreBlock(engineStoreFileBlock(entry, name)),
    run: runBlock,
    pace: createEnginePaceBlock,
    dataDir: (name) => {
      if (!NAME.test(name)) throw new Error('A folder name is lowercase letters, digits and dashes.');
      return path.join(app.getPath('home'), '.thinking-space', name);
    },
    codeFolders: services.codeFolders,
    githubToken: services.githubToken,
  };
}
