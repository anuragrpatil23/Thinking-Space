// ⚠ SECURITY-CRITICAL — the passwords that open a personal tab's documents
// (broker PDFs, bank spreadsheets, zips). Kept with safeStorage (the OS
// keychain / DPAPI), mode 0600, in the app's data folder: never in the vault,
// never logged, never sent anywhere, never returned to the renderer. Main hands
// them only to the document reader window (documentReaderWindowBlock.ts),
// which answers with the label of the one that worked.
// Contract: docs/contracts/SECURITY.md, "A personal tab's document passwords".
import { app, safeStorage } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';

const STORE_RELATIVE_PATH = path.join('secure-storage', 'tab-document-passwords.v1.json');

export interface DocumentPasswordBlock {
  label: string;
  value: string;
}

type StoredState = Record<string, Record<string, { value: string; updatedAt: string }>>;

const storePath = () => path.join(app.getPath('userData'), STORE_RELATIVE_PATH);

/** Any character below a space, or DEL: a line break, a tab, a NUL. */
const hasControlCharacter = (text: string): boolean => [...text].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f);

export function isTabIdBlock(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(value);
}

/** A label people read, such as "Finvasia – Rajeev": one line, no control characters. */
export function cleanDocumentPasswordLabelBlock(value: unknown): string {
  const label = typeof value === 'string' ? value.trim() : '';
  if (!label || label.length > 80 || hasControlCharacter(label)) throw new Error('A password needs a label of one line, up to 80 characters.');
  return label;
}

/** A password: kept exactly as typed (spaces included), one line. */
export function cleanDocumentPasswordValueBlock(value: unknown): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 256 || hasControlCharacter(value)) throw new Error('That is not a password this store can keep.');
  return value;
}

function assertTab(tab: unknown): string {
  if (!isTabIdBlock(tab)) throw new Error('That tab id is not valid.');
  return tab;
}

async function readState(): Promise<StoredState> {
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
    const state = JSON.parse(safeStorage.decryptString(Buffer.from(envelope.ciphertextBase64, 'base64'))) as { tabs?: unknown };
    return state.tabs && typeof state.tabs === 'object' ? (state.tabs as StoredState) : {};
  } catch (error) {
    // Never the contents: only that it could not be read.
    console.warn('[tab-document-passwords] secure store unreadable:', error instanceof Error ? error.name : 'unknown');
    throw new Error('The saved document passwords could not be read on this computer.');
  }
}

async function writeState(tabs: StoredState): Promise<void> {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('This computer offers no secure storage, so no password can be saved.');
  const ciphertextBase64 = safeStorage.encryptString(JSON.stringify({ tabs })).toString('base64');
  const file = storePath();
  await fsPromises.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await fsPromises.writeFile(temp, JSON.stringify({ version: 1, ciphertextBase64 }), { encoding: 'utf-8', mode: 0o600 });
  await fsPromises.rename(temp, file);
}

export function canKeepDocumentPasswordsBlock(): boolean {
  return safeStorage.isEncryptionAvailable();
}

/** The labels a tab has saved, in order. Never the values. */
export async function documentPasswordLabelsBlock(tab: unknown): Promise<string[]> {
  return Object.keys((await readState())[assertTab(tab)] ?? {}).sort((a, b) => a.localeCompare(b));
}

/** The tab's passwords with their values, for the document reader only. Main-only: never return these over IPC. */
export async function documentPasswordsForReaderBlock(tab: unknown): Promise<DocumentPasswordBlock[]> {
  const saved = (await readState())[assertTab(tab)] ?? {};
  return Object.keys(saved).sort((a, b) => a.localeCompare(b)).map((label) => ({ label, value: saved[label].value }));
}

/** Every tab's passwords, for unlocking a PDF that belongs to no tab (Explorer). Main-only, like the one above. */
export async function documentPasswordsOfEveryTabBlock(): Promise<DocumentPasswordBlock[]> {
  const state = await readState();
  const seen = new Set<string>();
  const out: DocumentPasswordBlock[] = [];
  for (const tab of Object.keys(state).sort()) {
    for (const label of Object.keys(state[tab]).sort((a, b) => a.localeCompare(b))) {
      const value = state[tab][label].value;
      if (seen.has(value)) continue;
      seen.add(value);
      out.push({ label, value });
    }
  }
  return out;
}

/** Save a password under a label (replacing one with the same label). Returns whether it was new. */
export async function saveDocumentPasswordBlock(tab: unknown, label: unknown, value: unknown, options: { onlyIfNew?: boolean } = {}): Promise<boolean> {
  const id = assertTab(tab);
  const cleanLabel = cleanDocumentPasswordLabelBlock(label);
  const cleanValue = cleanDocumentPasswordValueBlock(value);
  const state = await readState();
  const tabPasswords = state[id] ?? {};
  const isNew = !tabPasswords[cleanLabel];
  if (!isNew && options.onlyIfNew) return false;
  tabPasswords[cleanLabel] = { value: cleanValue, updatedAt: new Date().toISOString() };
  state[id] = tabPasswords;
  await writeState(state);
  return isNew;
}

export async function removeDocumentPasswordBlock(tab: unknown, label: unknown): Promise<void> {
  const id = assertTab(tab);
  const cleanLabel = cleanDocumentPasswordLabelBlock(label);
  const state = await readState();
  if (!state[id]?.[cleanLabel]) return;
  delete state[id][cleanLabel];
  if (Object.keys(state[id]).length === 0) delete state[id];
  await writeState(state);
}
