// ⚠ SECURITY-CRITICAL — what the app hands an engine (enginesBlock.ts): encrypted
// storage, running a program, the linked code folders, the saved GitHub token, a file in
// the vault (engineVaultFileBlock.ts) and its own tab's document passwords. None of it is reachable by a page except through a call an engine chose to offer. For
// user-requested changes: explain the risk in plain language and get an explicit yes
// first (docs/contracts/SECURITY.md § Security-critical files).
import { app } from 'electron';
import { execFile } from 'child_process';
import * as os from 'os';
import * as path from 'path';
import { resolveChildCwdBlock } from './childProcessCwdBlock';
import { createEncryptedStoreBlock } from './encryptedStoreBlock';
import { createEnginePaceBlock } from './enginePaceBlock';
import type { EngineEntryBlock } from './enginesBlock';
import type { EngineCodeFolderBlock, EngineDocumentPasswordsBlock, EngineRunOptionsBlock, EngineRunResultBlock, EngineSecureStoreBlock, EngineToolsBlock } from './engineTypesBlock';
import { engineVaultFileBlock } from './engineVaultFileBlock';
import { documentPasswordLabelsBlock, documentPasswordsForReaderBlock } from './tabDocumentPasswordStoreBlock';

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

/** One value of an engine's own. Without secure storage there is nothing saved to read. */
function secureStoreBlock<T>(fileName: string): EngineSecureStoreBlock<T> {
  const { available, read, write, clear } = createEncryptedStoreBlock<T>(fileName, 'logins saved for your tabs');
  return { available, read: async () => (available() ? read() : null), write, clear };
}

/** Whose passwords is settled by the build's index (a tab's engine has its tab's id), never by an argument.
 *  Refused, not empty, for an engine that is no tab's: "none saved" would be a wrong answer. */
function documentPasswordsBlock({ id, asks }: EngineEntryBlock): EngineDocumentPasswordsBlock {
  if (!asks) throw new Error('Only the engine of a personal tab can read saved document passwords, and only its own tab\'s.');
  return {
    labels: () => documentPasswordLabelsBlock(id),
    valueOf: async (label) => {
      const wanted = typeof label === 'string' ? label.trim() : ''; // as it was saved
      return (await documentPasswordsForReaderBlock(id)).find(saved => saved.label === wanted)?.value ?? null;
    },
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
    vaultFile: engineVaultFileBlock,
    documentPasswords: () => documentPasswordsBlock(entry),
  };
}
