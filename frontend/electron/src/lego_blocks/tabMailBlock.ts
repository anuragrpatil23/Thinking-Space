// ⚠ SECURITY-CRITICAL — a personal tab's mail, over IMAP, from main only (a
// renderer has no TCP, and mail servers are not in the CSP). General: any
// IMAP host over TLS on 993, with Gmail's search and labels when the server
// is Gmail. What a tab may do, and nothing else:
//   - fetch: read messages, their attachments and text. The mailbox is opened
//     read-only (EXAMINE), so a fetch can never mark a message read;
//   - mark: set or clear "read" on messages the tab names, and add a label
//     (creating it once if missing). A label may be swapped: `unlabel` takes one
//     off only in a call that adds another, after the new one is on. Never
//     delete, move, archive, flag, send, or only take a label away; system
//     labels (\Trash, [Gmail]/…, INBOX) are refused both ways, because on Gmail
//     adding or removing one moves the message.
// Nothing is written to disk here: the tab saves what it wants with the kit's
// own save, which cleans names and never overwrites. The password never leaves
// main; errors are this file's own words, never the server's.
// Contract: docs/contracts/SECURITY.md, "A personal tab's mail".
import { ipcMain } from 'electron';
import { ImapFlow, type FetchMessageObject, type SearchObject } from 'imapflow';
import { convert as htmlToText } from 'html-to-text';
import { simpleParser } from 'mailparser';
import {
  cleanTabMailLoginBlock,
  forgetTabMailLoginBlock,
  readTabMailLoginBlock,
  saveTabMailLoginBlock,
  tabMailStatusBlock,
  type TabMailLoginBlock,
} from './tabMailLoginStoreBlock';

export const TAB_MAIL_MAX_BYTES_BLOCK = 200 * 1024 * 1024;
const MAX_MESSAGES = 500;
const TIMEOUT_MS = 60_000;

/** The part of ImapFlow this file uses, so tests can hand in a fake server. */
export interface TabMailClientBlock {
  capabilities: Map<string, boolean | number>;
  connect(): Promise<void>;
  logout(): Promise<void>;
  list(): Promise<Array<{ path: string; specialUse?: string; flags?: Set<string> }>>;
  mailboxOpen(path: string, options: { readOnly: boolean }): Promise<unknown>;
  search(query: SearchObject, options: { uid: true }): Promise<number[] | false | undefined>;
  fetchAll(range: number[], query: Record<string, boolean>, options: { uid: true }): Promise<FetchMessageObject[]>;
  fetchOne(range: string, query: Record<string, boolean>, options: { uid: true }): Promise<FetchMessageObject | false>;
  messageFlagsAdd(range: number[], flags: string[], options: { uid: true; useLabels?: boolean }): Promise<boolean>;
  messageFlagsRemove(range: number[], flags: string[], options: { uid: true; useLabels?: boolean }): Promise<boolean>;
  mailboxCreate(path: string): Promise<unknown>;
}

export type TabMailConnectBlock = (login: TabMailLoginBlock) => TabMailClientBlock;

const connectImap: TabMailConnectBlock = (login) => new ImapFlow({
  host: login.host,
  port: 993,
  secure: true,
  auth: { user: login.address, pass: login.password },
  logger: false,
  disableAutoIdle: true,
  connectionTimeout: TIMEOUT_MS,
  greetingTimeout: TIMEOUT_MS,
  socketTimeout: TIMEOUT_MS,
}) as unknown as TabMailClientBlock;

export interface TabMailFetchInputBlock {
  search?: string;
  since?: string;
  unreadOnly?: boolean;
  extensions?: string[];
  withText?: boolean;
  limit?: number;
  /** Message ids the tab already holds: left out before anything is downloaded. */
  skipIds?: string[];
}

export interface TabMailMessageBlock {
  id: string;
  date: string;
  from: string;
  subject: string;
  labels: string[];
  read: boolean;
  attachments: Array<{ name: string; type: string; bytes: Uint8Array }>;
  text?: string;
  /** The HTML part as plain text (cells apart, rows on lines); '' when there is none. */
  htmlText?: string;
}

export interface TabMailFetchResultBlock {
  messages: TabMailMessageBlock[];
  /** More matched than one fetch takes (count or 200 MB): fetch again for the rest. */
  more: boolean;
  /** Messages too large for one fetch on their own, left on the server. */
  tooLarge: Array<{ id: string; subject: string; size: number }>;
}

/** Turns the server's refusal into words that never repeat what was sent. */
function mailProblem(error: unknown, host: string): Error {
  const e = (error ?? {}) as { authenticationFailed?: boolean; code?: string };
  if (e.authenticationFailed) return new Error('The mail server refused this address and password.');
  if (e.code && ['ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN', 'NoConnection'].includes(e.code)) return new Error(`Could not reach ${host}. Check the network.`);
  if (error instanceof TabMailRefusal) return error;
  return new Error(`The mail server at ${host} did not answer as expected.`);
}

/** A refusal of this file's own, whose words are safe to pass on. */
class TabMailRefusal extends Error {}
const refuse = (text: string) => new TabMailRefusal(text);

async function withClient<T>(login: TabMailLoginBlock, connect: TabMailConnectBlock, work: (client: TabMailClientBlock) => Promise<T>): Promise<T> {
  const client = connect(login);
  try {
    await client.connect();
    return await work(client);
  } catch (error) {
    throw mailProblem(error, login.host);
  } finally {
    await client.logout().catch(() => undefined);
  }
}

const isGmail = (client: TabMailClientBlock) => client.capabilities.has('X-GM-EXT-1');

/** Gmail keeps every message in All Mail (whatever its language); elsewhere the inbox. */
async function openMailbox(client: TabMailClientBlock, readOnly: boolean): Promise<void> {
  let path = 'INBOX';
  if (isGmail(client)) path = (await client.list()).find((box) => box.specialUse === '\\All')?.path ?? 'INBOX';
  await client.mailboxOpen(path, { readOnly });
}

const MESSAGE_ID = /^(\d{1,25}|uid-\d{1,12})$/;

/**
 * The HTML part as text only: tables as rows and cells, no scripts, styles,
 * images or link addresses. Some senders print a figure only here.
 */
export function mailHtmlAsTextBlock(html: string | false | undefined): string {
  if (!html) return '';
  return htmlToText(html, {
    wordwrap: false,
    selectors: [
      { selector: 'a', options: { ignoreHref: true } },
      { selector: 'img', format: 'skip' },
      { selector: 'table', format: 'dataTable' },
    ],
  }).trim();
}

export function cleanTabMailFetchBlock(input: unknown): Required<Omit<TabMailFetchInputBlock, 'since'>> & { since: string | null } {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const search = typeof raw.search === 'string' ? raw.search.trim() : '';
  if (search.length > 2000 || /[\r\n\0]/.test(search)) throw refuse('That search is too long or has line breaks.');
  const since = typeof raw.since === 'string' && raw.since ? raw.since : null;
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) throw refuse('"since" must be a day written YYYY-MM-DD.');
  const extensions = Array.isArray(raw.extensions) ? raw.extensions.map((ext) => String(ext).toLowerCase().replace(/^\./, '')) : [];
  if (extensions.length > 30 || extensions.some((ext) => !/^[a-z0-9]{1,10}$/.test(ext))) throw refuse('Extensions are short words such as "pdf".');
  const limit = raw.limit === undefined ? 200 : Number(raw.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MESSAGES) throw refuse(`"limit" is a whole number from 1 to ${MAX_MESSAGES}.`);
  const skipIds = Array.isArray(raw.skipIds) ? raw.skipIds.map(String) : [];
  if (skipIds.length > 20_000 || skipIds.some((id) => !MESSAGE_ID.test(id))) throw refuse('"skipIds" are ids a fetch gave.');
  return { search, since, unreadOnly: raw.unreadOnly === true, extensions, withText: raw.withText === true, limit, skipIds };
}

const idOf = (message: FetchMessageObject) => message.emailId ?? `uid-${message.uid}`;
const sinceDate = (day: string) => new Date(`${day}T00:00:00Z`);

export async function fetchTabMailBlock(login: TabMailLoginBlock, input: unknown, connect: TabMailConnectBlock = connectImap): Promise<TabMailFetchResultBlock> {
  const query = cleanTabMailFetchBlock(input);
  return withClient(login, connect, async (client) => {
    await openMailbox(client, true);
    const search: SearchObject = {};
    if (query.search) {
      if (isGmail(client)) search.gmraw = query.search;
      else search.text = query.search;
    }
    if (query.since) search.since = sinceDate(query.since);
    if (query.unreadOnly) search.seen = false;
    if (!Object.keys(search).length) search.all = true;
    const uids = [...((await client.search(search, { uid: true })) || [])].sort((a, b) => a - b);
    const result: TabMailFetchResultBlock = { messages: [], more: false, tooLarge: [] };
    if (!uids.length) return result;
    const skip = new Set(query.skipIds);
    const headQuery = { uid: true, envelope: true, internalDate: true, size: true, flags: true, labels: true, emailId: true };
    // Heads are small: read them all to leave out the ones the tab holds, then take the limit.
    const fresh = skip.size ? (await client.fetchAll(uids, headQuery, { uid: true })).filter((head) => !skip.has(idOf(head))) : null;
    const remaining = fresh ? fresh.length : uids.length;
    result.more = remaining > query.limit;
    const heads = fresh
      ? fresh.sort((a, b) => a.uid - b.uid).slice(0, query.limit)
      : await client.fetchAll(uids.slice(0, query.limit), headQuery, { uid: true });
    let total = 0;
    let filled = false;
    for (const head of heads.sort((a, b) => a.uid - b.uid)) {
      const size = head.size ?? 0;
      if (size > TAB_MAIL_MAX_BYTES_BLOCK) {
        result.tooLarge.push({ id: idOf(head), subject: head.envelope?.subject ?? '', size });
        continue;
      }
      // Once filled, the rest wait for the next fetch, in order; only the too-large are still named.
      if (filled || total + size > TAB_MAIL_MAX_BYTES_BLOCK) { filled = true; result.more = true; continue; }
      total += size;
      const full = await client.fetchOne(String(head.uid), { uid: true, source: true }, { uid: true });
      if (!full || !full.source) continue;
      const parsed = await simpleParser(full.source);
      const from = head.envelope?.from?.[0];
      const date = head.internalDate ?? head.envelope?.date;
      result.messages.push({
        id: idOf(head),
        date: date ? new Date(date).toISOString() : '',
        from: from ? (from.name ? `${from.name} <${from.address ?? ''}>` : from.address ?? '') : '',
        subject: head.envelope?.subject ?? '',
        labels: [...(head.labels ?? [])],
        read: Boolean(head.flags?.has('\\Seen')),
        attachments: parsed.attachments
          .filter((part) => part.filename && (!query.extensions.length || query.extensions.includes(part.filename.split('.').pop()?.toLowerCase() ?? '')))
          .map((part) => ({ name: part.filename!, type: part.contentType, bytes: new Uint8Array(part.content) })),
        ...(query.withText ? { text: parsed.text ?? '', htmlText: mailHtmlAsTextBlock(parsed.html) } : {}),
      });
    }
    return result;
  });
}

export interface TabMailMarkInputBlock {
  ids: string[];
  read?: boolean;
  label?: string;
  /** A label to take off in exchange for `label`; refused without it. */
  unlabel?: string;
}

/** A label a person made: never a system one, which on Gmail would move the message. */
export function cleanTabMailLabelBlock(label: unknown): string {
  const text = typeof label === 'string' ? label.trim() : '';
  if (!text || text.length > 100 || [...text].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f)) throw refuse('A label is one line, up to 100 characters.');
  if (text.startsWith('\\') || /^\[gmail\]/i.test(text) || /^(inbox|spam|trash|sent|drafts|important|starred)$/i.test(text)) throw refuse(`"${text}" is a system label; only a label of the person's own can be added or taken off.`);
  return text;
}

export function cleanTabMailMarkBlock(input: unknown): { ids: string[]; read: boolean | null; label: string | null; unlabel: string | null } {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const ids = Array.isArray(raw.ids) ? raw.ids.map(String) : [];
  if (!ids.length || ids.length > MAX_MESSAGES || ids.some((id) => !MESSAGE_ID.test(id))) throw refuse('Name the messages by the ids a fetch gave.');
  const read = typeof raw.read === 'boolean' ? raw.read : null;
  const label = raw.label === undefined || raw.label === null ? null : cleanTabMailLabelBlock(raw.label);
  const unlabel = raw.unlabel === undefined || raw.unlabel === null ? null : cleanTabMailLabelBlock(raw.unlabel);
  if (unlabel !== null && label === null) throw refuse('A label comes off only in exchange for another: give the label to add too.');
  if (unlabel !== null && unlabel.toLowerCase() === label!.toLowerCase()) throw refuse('The label to add and the label to take off are the same.');
  if (read === null && label === null) throw refuse('Say what to mark: read, a label, or both.');
  return { ids, read, label, unlabel };
}

export async function markTabMailBlock(login: TabMailLoginBlock, input: unknown, connect: TabMailConnectBlock = connectImap): Promise<{ marked: string[]; missing: string[] }> {
  const mark = cleanTabMailMarkBlock(input);
  return withClient(login, connect, async (client) => {
    if (mark.label && !isGmail(client)) throw refuse('Labels are a Gmail feature; this server has none.');
    await openMailbox(client, false);
    const found = new Map<string, number>();
    for (const id of mark.ids) {
      if (id.startsWith('uid-')) { found.set(id, Number(id.slice(4))); continue; }
      if (!isGmail(client)) continue;
      const hit = await client.search({ emailId: id }, { uid: true });
      if (hit && hit.length) found.set(id, hit[0]);
    }
    const uids = [...found.values()];
    if (uids.length) {
      if (mark.read === true) await client.messageFlagsAdd(uids, ['\\Seen'], { uid: true });
      if (mark.read === false) await client.messageFlagsRemove(uids, ['\\Seen'], { uid: true });
      if (mark.label) {
        const boxes = await client.list();
        if (!boxes.some((box) => box.path.toLowerCase() === mark.label!.toLowerCase())) await client.mailboxCreate(mark.label);
        const added = await client.messageFlagsAdd(uids, [mark.label], { uid: true, useLabels: true });
        // The old label goes only once the new one is on, so a message is never left with neither.
        if (mark.unlabel) {
          if (!added) throw refuse('The new label could not be added, so the old one was left on.');
          if (!await client.messageFlagsRemove(uids, [mark.unlabel], { uid: true, useLabels: true })) throw refuse('The new label was added, but the old one could not be taken off.');
        }
      }
    }
    return { marked: [...found.keys()], missing: mark.ids.filter((id) => !found.has(id)) };
  });
}

/** The person's own labels (or folders elsewhere): not INBOX, not the server's system ones. */
export async function listTabMailLabelsBlock(login: TabMailLoginBlock, connect: TabMailConnectBlock = connectImap): Promise<string[]> {
  return withClient(login, connect, async (client) => (await client.list())
    .filter((box) => !box.specialUse && !box.flags?.has('\\Noselect') && box.path.toUpperCase() !== 'INBOX' && !/^\[gmail\]/i.test(box.path))
    .map((box) => box.path)
    .sort((a, b) => a.localeCompare(b)));
}

/** Proves a login by connecting with it, and keeps it only then. */
export async function loginTabMailBlock(tab: unknown, input: unknown, connect: TabMailConnectBlock = connectImap) {
  const login = cleanTabMailLoginBlock(input);
  await withClient(login, connect, async () => undefined);
  return saveTabMailLoginBlock(tab, login);
}

async function savedLogin(tab: unknown): Promise<TabMailLoginBlock> {
  const login = await readTabMailLoginBlock(tab);
  if (!login) throw new Error('This tab has no mail login yet.');
  return login;
}

export function registerTabMailIpcBlock(): void {
  ipcMain.handle('tabMail:status', async (_event, tab: unknown) => tabMailStatusBlock(tab));
  ipcMain.handle('tabMail:login', async (_event, tab: unknown, input: unknown) => loginTabMailBlock(tab, input));
  ipcMain.handle('tabMail:forget', async (_event, tab: unknown) => forgetTabMailLoginBlock(tab));
  ipcMain.handle('tabMail:fetch', async (_event, tab: unknown, input: unknown) => fetchTabMailBlock(await savedLogin(tab), input));
  ipcMain.handle('tabMail:labels', async (_event, tab: unknown) => listTabMailLabelsBlock(await savedLogin(tab)));
  ipcMain.handle('tabMail:mark', async (_event, tab: unknown, input: unknown) => markTabMailBlock(await savedLogin(tab), input));
}
