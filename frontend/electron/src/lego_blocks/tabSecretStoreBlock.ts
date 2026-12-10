// ⚠ SECURITY-CRITICAL — keeps the secrets personal tabs save (API keys, tokens)
// via safeStorage. Never log a value or return it to the renderer.
//
// The rule that makes a general store safe (docs/contracts/SECURITY.md):
// a secret is saved together with ONE host, and main is the only one that
// ever uses it, in an https request to exactly that host. The renderer can
// save, clear, read back the last four characters, and ask main to make a
// request; it never gets the value. A request names the place the secret goes
// with the text `{{secret}}` in a header or in the address's query.
//
// Same shape as githubTokenStoreBlock.ts: one encrypted JSON envelope in
// userData, written atomically with mode 0600, unreadable ciphertext treated
// as empty so the next save replaces it.

import { app, safeStorage } from 'electron';
import * as fsPromises from 'fs/promises';
import * as https from 'https';
import * as path from 'path';

const STORE_RELATIVE_PATH = path.join('secure-storage', 'tab-secrets.v1.json');
const SECRET_PLACEHOLDER = '{{secret}}';
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 30_000;
const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

interface StoredTabSecret {
  value: string;
  host: string;
  updatedAt: string;
}

export interface TabSecretStatusBlock {
  saved: boolean;
  /** "…a1b2": enough to recognise the secret. */
  hint: string;
  /** The only host the secret is ever sent to. */
  host: string;
}

export interface TabSecretRequestBlock {
  tab: unknown;
  name: unknown;
  url: unknown;
  method?: unknown;
  headers?: unknown;
  body?: unknown;
}

const storePath = () => path.join(app.getPath('userData'), STORE_RELATIVE_PATH);

/** A tab id or a secret's name: lowercase words joined by dashes. */
export function isTabSecretIdBlock(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(value);
}

/** A public host name such as `api.example.com`: no address, no port, no local name. */
export function isTabSecretHostBlock(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 253) return false;
  if (!/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value)) return false;
  return !value.endsWith('.local') && !value.endsWith('.internal') && !value.endsWith('.localhost');
}

/** A secret's value: printable, no line breaks, a sane length. */
export function isTabSecretValueBlock(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 4000 && /^[\x20-\x7E]+$/.test(value);
}

function secretKey(tab: unknown, name: unknown): string {
  if (!isTabSecretIdBlock(tab)) throw new Error('That tab id is not valid.');
  if (!isTabSecretIdBlock(name)) throw new Error('That secret name is not valid.');
  return `${tab}/${name}`;
}

async function readAll(): Promise<Record<string, StoredTabSecret>> {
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
    const state = JSON.parse(safeStorage.decryptString(Buffer.from(envelope.ciphertextBase64, 'base64'))) as { secrets?: unknown };
    const out: Record<string, StoredTabSecret> = {};
    if (!state.secrets || typeof state.secrets !== 'object') return out;
    for (const [key, entry] of Object.entries(state.secrets as Record<string, Partial<StoredTabSecret>>)) {
      if (isTabSecretValueBlock(entry?.value) && isTabSecretHostBlock(entry?.host)) {
        out[key] = { value: entry.value, host: entry.host, updatedAt: String(entry.updatedAt ?? '') };
      }
    }
    return out;
  } catch (error) {
    console.warn('[tab-secrets] secure store unreadable, resetting on next save:', error instanceof Error ? error.message : 'unknown');
    return {};
  }
}

async function writeAll(secrets: Record<string, StoredTabSecret>): Promise<void> {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is unavailable on this device/runtime.');
  const ciphertextBase64 = safeStorage.encryptString(JSON.stringify({ secrets })).toString('base64');
  const file = storePath();
  await fsPromises.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await fsPromises.writeFile(temp, JSON.stringify({ version: 1, ciphertextBase64 }), { encoding: 'utf-8', mode: 0o600 });
  await fsPromises.rename(temp, file);
}

export async function readTabSecretStatusBlock(tab: unknown, name: unknown): Promise<TabSecretStatusBlock> {
  const entry = (await readAll())[secretKey(tab, name)];
  if (!entry) return { saved: false, hint: '', host: '' };
  return { saved: true, hint: entry.value.length >= 12 ? `…${entry.value.slice(-4)}` : '', host: entry.host };
}

export async function saveTabSecretBlock(tab: unknown, name: unknown, value: unknown, host: unknown): Promise<TabSecretStatusBlock> {
  const key = secretKey(tab, name);
  const trimmed = typeof value === 'string' ? value.trim() : '';
  const cleanHost = typeof host === 'string' ? host.trim().toLowerCase() : '';
  if (!isTabSecretValueBlock(trimmed)) throw new Error('That does not look like a key or token.');
  if (!isTabSecretHostBlock(cleanHost)) throw new Error('A secret needs the one site it is for, such as api.example.com.');
  const all = await readAll();
  all[key] = { value: trimmed, host: cleanHost, updatedAt: new Date().toISOString() };
  await writeAll(all);
  return readTabSecretStatusBlock(tab, name);
}

export async function clearTabSecretBlock(tab: unknown, name: unknown): Promise<TabSecretStatusBlock> {
  const key = secretKey(tab, name);
  const all = await readAll();
  if (all[key]) {
    delete all[key];
    await writeAll(all);
  }
  return { saved: false, hint: '', host: '' };
}

/**
 * The checked parts of a request, before the secret goes in. Exported for its
 * test: the address must be https, on the saved host exactly, with no login
 * part and no port; headers are plain single-line text.
 */
export function checkTabSecretRequestBlock(input: TabSecretRequestBlock, savedHost: string): {
  url: URL;
  method: string;
  headers: Record<string, string>;
  body: string;
} {
  if (typeof input.url !== 'string') throw new Error('A request needs an address.');
  let url: URL;
  try {
    url = new URL(input.url);
  } catch {
    throw new Error('That address is not valid.');
  }
  if (url.protocol !== 'https:') throw new Error('A request with a secret must use https.');
  if (url.username || url.password || url.port) throw new Error('That address is not allowed.');
  if (url.hostname.toLowerCase() !== savedHost) throw new Error(`This secret is only for ${savedHost}.`);
  const method = typeof input.method === 'string' ? input.method.toUpperCase() : 'GET';
  if (!ALLOWED_METHODS.has(method)) throw new Error('That request method is not allowed.');
  const headers: Record<string, string> = {};
  if (input.headers !== undefined) {
    if (!input.headers || typeof input.headers !== 'object' || Array.isArray(input.headers)) throw new Error('Headers must be a list of names and values.');
    for (const [name, value] of Object.entries(input.headers as Record<string, unknown>)) {
      if (!/^[A-Za-z0-9-]{1,64}$/.test(name) || typeof value !== 'string' || !/^[\x20-\x7E]{0,4000}$/.test(value)) {
        throw new Error('A header is not valid.');
      }
      if (name.toLowerCase() === 'host') throw new Error('The Host header cannot be set.');
      headers[name] = value;
    }
  }
  const body = typeof input.body === 'string' ? input.body : '';
  if (body.length > 1024 * 1024) throw new Error('That request is too large.');
  return { url, method, headers, body };
}

/**
 * Make one https request to the secret's own host, putting the secret where
 * `{{secret}}` stands in a header or the query. Redirects are returned, never
 * followed: following one could carry the secret to another site.
 */
export async function requestWithTabSecretBlock(
  input: TabSecretRequestBlock,
  assertPublicUrl: (url: string) => string,
): Promise<{ status: number; body: string }> {
  const entry = (await readAll())[secretKey(input.tab, input.name)];
  if (!entry) throw new Error('No secret is saved under that name.');
  const checked = checkTabSecretRequestBlock(input, entry.host);
  assertPublicUrl(checked.url.toString());

  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(checked.headers)) headers[name] = value.split(SECRET_PLACEHOLDER).join(entry.value);
  const target = new URL(checked.url.toString());
  for (const [param, value] of [...target.searchParams.entries()]) {
    if (value.includes(SECRET_PLACEHOLDER)) target.searchParams.set(param, value.split(SECRET_PLACEHOLDER).join(entry.value));
  }
  if (checked.body) headers['Content-Length'] = String(Buffer.byteLength(checked.body));

  return new Promise((resolve, reject) => {
    const request = https.request(target, { method: checked.method, headers }, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_RESPONSE_BYTES) {
          request.destroy(new Error('The answer was too large.'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf-8') }));
    });
    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error('The request took too long.')));
    // The message can quote the address, which holds the secret when it rides in the query.
    request.on('error', (error) => reject(new Error(String(error.message).split(entry.value).join('…'))));
    if (checked.body) request.write(checked.body);
    request.end();
  });
}
