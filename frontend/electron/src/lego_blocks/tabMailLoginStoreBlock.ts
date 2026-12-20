// ⚠ SECURITY-CRITICAL — the mail login a personal tab saves (an address and an
// app password for one IMAP host). Kept with safeStorage, mode 0600, in the
// app's data folder: never in the vault, never logged, never returned to the
// renderer. Only tabMailBlock.ts reads it, to connect to that one host.
// Contract: docs/contracts/SECURITY.md, "A personal tab's mail".
import { app, safeStorage } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { isTabSecretHostBlock, isTabSecretIdBlock } from './tabSecretStoreBlock';

const STORE_RELATIVE_PATH = path.join('secure-storage', 'tab-mail-logins.v1.json');
export const TAB_MAIL_DEFAULT_HOST_BLOCK = 'imap.gmail.com';

export interface TabMailLoginBlock {
  host: string;
  address: string;
  password: string;
}

export interface TabMailStatusBlock {
  saved: boolean;
  address: string;
  host: string;
}

const storePath = () => path.join(app.getPath('userData'), STORE_RELATIVE_PATH);
const hasControlCharacter = (text: string): boolean => [...text].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f);

export function cleanTabMailTabBlock(tab: unknown): string {
  if (!isTabSecretIdBlock(tab)) throw new Error('That tab id is not valid.');
  return tab;
}

/** Checks a login as typed. Gmail shows an app password in groups of four: the spaces are not part of it. */
export function cleanTabMailLoginBlock(input: unknown): TabMailLoginBlock {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const host = typeof raw.host === 'string' && raw.host.trim() ? raw.host.trim().toLowerCase() : TAB_MAIL_DEFAULT_HOST_BLOCK;
  if (!isTabSecretHostBlock(host)) throw new Error('That mail server name is not valid.');
  const address = typeof raw.address === 'string' ? raw.address.trim() : '';
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new Error('That is not an email address.');
  let password = typeof raw.password === 'string' ? raw.password : '';
  if (host === TAB_MAIL_DEFAULT_HOST_BLOCK && /^[a-z]{4}( [a-z]{4}){3}$/i.test(password.trim())) password = password.replace(/\s+/g, '');
  if (password.length < 1 || password.length > 256 || hasControlCharacter(password)) throw new Error('That is not a password this store can keep.');
  return { host, address, password };
}

async function readAll(): Promise<Record<string, TabMailLoginBlock>> {
  if (!safeStorage.isEncryptionAvailable()) return {};
  let raw: string;
  try {
    raw = await fsPromises.readFile(storePath(), 'utf-8');
  } catch {
    return {};
  }
  try {
    const envelope = JSON.parse(raw) as { version?: unknown; ciphertextBase64?: unknown };
    if (envelope.version !== 1 || typeof envelope.ciphertextBase64 !== 'string') return {};
    const state = JSON.parse(safeStorage.decryptString(Buffer.from(envelope.ciphertextBase64, 'base64'))) as { logins?: unknown };
    const out: Record<string, TabMailLoginBlock> = {};
    for (const [tab, entry] of Object.entries((state.logins ?? {}) as Record<string, unknown>)) {
      try { out[cleanTabMailTabBlock(tab)] = cleanTabMailLoginBlock(entry); } catch { /* an entry this version cannot use is dropped */ }
    }
    return out;
  } catch {
    console.warn('[tab-mail] secure store unreadable, resetting on next save');
    return {};
  }
}

async function writeAll(logins: Record<string, TabMailLoginBlock>): Promise<void> {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is unavailable on this device.');
  const ciphertextBase64 = safeStorage.encryptString(JSON.stringify({ logins })).toString('base64');
  const file = storePath();
  await fsPromises.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await fsPromises.writeFile(temp, JSON.stringify({ version: 1, ciphertextBase64 }), { encoding: 'utf-8', mode: 0o600 });
  await fsPromises.rename(temp, file);
}

/** Main only: the login itself. */
export async function readTabMailLoginBlock(tab: unknown): Promise<TabMailLoginBlock | null> {
  return (await readAll())[cleanTabMailTabBlock(tab)] ?? null;
}

/** What the renderer may know: whether there is a login, for which address and server. */
export async function tabMailStatusBlock(tab: unknown): Promise<TabMailStatusBlock> {
  const login = await readTabMailLoginBlock(tab);
  return login ? { saved: true, address: login.address, host: login.host } : { saved: false, address: '', host: '' };
}

export async function saveTabMailLoginBlock(tab: unknown, login: TabMailLoginBlock): Promise<TabMailStatusBlock> {
  const all = await readAll();
  all[cleanTabMailTabBlock(tab)] = cleanTabMailLoginBlock(login);
  await writeAll(all);
  return tabMailStatusBlock(tab);
}

export async function forgetTabMailLoginBlock(tab: unknown): Promise<TabMailStatusBlock> {
  const all = await readAll();
  const key = cleanTabMailTabBlock(tab);
  if (all[key]) {
    delete all[key];
    await writeAll(all);
  }
  return { saved: false, address: '', host: '' };
}
