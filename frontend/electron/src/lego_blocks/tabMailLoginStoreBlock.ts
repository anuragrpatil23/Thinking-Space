// ⚠ SECURITY-CRITICAL — the mail login a personal tab saves (an address and an
// app password for one IMAP host). Kept with safeStorage, mode 0600, in the
// app's data folder: never in the vault, never logged, never returned to the
// renderer. Only tabMailBlock.ts reads it, to connect to that one host.
// Contract: docs/contracts/SECURITY.md, "A personal tab's mail".
import { createEncryptedStoreBlock } from './encryptedStoreBlock';
import { isTabSecretHostBlock, isTabSecretIdBlock } from './tabSecretStoreBlock';

const store = createEncryptedStoreBlock<{ logins: Record<string, TabMailLoginBlock> }>('tab-mail-logins.v1.json', 'mail logins of your tabs');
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

function usableLogins(state: { logins?: unknown } | null): Record<string, TabMailLoginBlock> {
  const out: Record<string, TabMailLoginBlock> = {};
  for (const [tab, entry] of Object.entries((state?.logins ?? {}) as Record<string, unknown>)) {
    try { out[cleanTabMailTabBlock(tab)] = cleanTabMailLoginBlock(entry); } catch { /* an entry this version cannot use is dropped */ }
  }
  return out;
}

/** Main only: the login itself. */
export async function readTabMailLoginBlock(tab: unknown): Promise<TabMailLoginBlock | null> {
  return usableLogins(await store.read())[cleanTabMailTabBlock(tab)] ?? null;
}

/** What the renderer may know: whether there is a login, for which address and server. */
export async function tabMailStatusBlock(tab: unknown): Promise<TabMailStatusBlock> {
  const login = await readTabMailLoginBlock(tab);
  return login ? { saved: true, address: login.address, host: login.host } : { saved: false, address: '', host: '' };
}

export async function saveTabMailLoginBlock(tab: unknown, login: TabMailLoginBlock): Promise<TabMailStatusBlock> {
  const entry = { [cleanTabMailTabBlock(tab)]: cleanTabMailLoginBlock(login) };
  await store.change(now => ({ logins: { ...usableLogins(now), ...entry } }));
  return tabMailStatusBlock(tab);
}

export async function forgetTabMailLoginBlock(tab: unknown): Promise<TabMailStatusBlock> {
  const key = cleanTabMailTabBlock(tab);
  await store.change((now) => {
    const { [key]: gone, ...rest } = usableLogins(now);
    return gone ? { logins: rest } : null;
  });
  return { saved: false, address: '', host: '' };
}
