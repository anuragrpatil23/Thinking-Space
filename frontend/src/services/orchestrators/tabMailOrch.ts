import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'

// A personal tab's mail: the desktop app connects to one IMAP server over TLS with
// the login the tab saved (electron/src/lego_blocks/tabMailBlock.ts). The page
// fetches messages with their attachments as bytes, then saves what it wants with
// saveTabFilesOrch (which cleans names and never overwrites), and marks messages
// read or adds a label of the person's own. Nothing can be deleted, moved or sent.
// The password goes in once and never comes back. Desktop app only.

export interface TabMailStatusBlock {
  saved: boolean
  address: string
  host: string
}

export interface TabMailQueryBlock {
  /** Gmail search words on Gmail (`has:attachment label:work -label:"USED"`); elsewhere, text to find. */
  search?: string
  /** Only mail received on or after this day, YYYY-MM-DD. */
  since?: string
  unreadOnly?: boolean
  /** Only attachments with these extensions, e.g. ['pdf', 'zip']. None given: every attachment. */
  extensions?: string[]
  /** Also give each message's text (the plain part, else the HTML part as text). */
  withText?: boolean
  /** At most this many messages, oldest first (default 200, at most 500). */
  limit?: number
  /** Ids of messages the tab already holds: left out before anything is downloaded, so a mail two searches find comes once. */
  skipIds?: string[]
}

export interface TabMailMessageBlock {
  /** Pass to markTabMailOrch. */
  id: string
  /** ISO time it was received. */
  date: string
  from: string
  subject: string
  /** Its Gmail labels; empty elsewhere. */
  labels: string[]
  read: boolean
  attachments: Array<{ name: string; type: string; bytes: Uint8Array }>
  text?: string
  /** With `withText`: the HTML part as plain text (cells apart, rows on lines), for figures some senders print only there. '' when there is none. */
  htmlText?: string
}

export interface TabMailFetchBlock {
  messages: TabMailMessageBlock[]
  /** More matched than one fetch takes (the limit, or 200 MB): fetch again for the rest. */
  more: boolean
  /** Messages over 200 MB on their own, left on the server. */
  tooLarge: Array<{ id: string; subject: string; size: number }>
}

interface MailBridge {
  tabMailStatus?(tab: string): Promise<TabMailStatusBlock>
  tabMailLogin?(tab: string, input: { address: string; password: string; host?: string }): Promise<TabMailStatusBlock>
  tabMailForget?(tab: string): Promise<TabMailStatusBlock>
  tabMailFetch?(tab: string, input: TabMailQueryBlock): Promise<TabMailFetchBlock>
  tabMailLabels?(tab: string): Promise<string[]>
  tabMailMark?(tab: string, input: { ids: string[]; read?: boolean; label?: string; unlabel?: string }): Promise<{ marked: string[]; missing: string[] }>
}

const NO_LOGIN: TabMailStatusBlock = { saved: false, address: '', host: '' }
const bridge = (): MailBridge | undefined => (isElectron() ? (window.electronAPI as MailBridge | undefined) : undefined)

/** Mail is reached by the desktop app only; on the phone and in a browser a tab has none. */
export function canUseTabMailOrch(): boolean {
  return Boolean(bridge()?.tabMailFetch)
}

function needBridge(): Required<MailBridge> {
  const found = bridge()
  if (!found?.tabMailFetch) throw new Error('Mail can be reached from the desktop app only.')
  return found as Required<MailBridge>
}

export async function readTabMailStatusOrch(tab: string): Promise<TabMailStatusBlock> {
  return canUseTabMailOrch() ? needBridge().tabMailStatus(tab) : NO_LOGIN
}

/** Logs in once to prove the address and (app) password, and keeps them only then. `host` defaults to imap.gmail.com. */
export async function saveTabMailLoginOrch(tab: string, login: { address: string; password: string; host?: string }): Promise<TabMailStatusBlock> {
  return needBridge().tabMailLogin(tab, login)
}

export async function forgetTabMailLoginOrch(tab: string): Promise<TabMailStatusBlock> {
  return canUseTabMailOrch() ? needBridge().tabMailForget(tab) : NO_LOGIN
}

/**
 * Fetches matching mail, read-only: fetching never marks a message read. Messages come
 * oldest first; when `more` is true, fetch again (after marking or labelling what was
 * used, or with a later `since`).
 */
export async function fetchTabMailOrch(tab: string, query: TabMailQueryBlock = {}): Promise<TabMailFetchBlock> {
  if (query.since && !/^\d{4}-\d{2}-\d{2}$/.test(query.since)) throw new Error('"since" is a day written YYYY-MM-DD.')
  const extensions = query.extensions?.map(ext => ext.toLowerCase().replace(/^\./, ''))
  const answer = await needBridge().tabMailFetch(tab, { ...query, ...(extensions ? { extensions } : {}) })
  return {
    ...answer,
    messages: answer.messages.map(message => ({
      ...message,
      attachments: message.attachments.map(file => ({ ...file, bytes: file.bytes instanceof Uint8Array ? file.bytes : new Uint8Array(file.bytes) })),
    })),
  }
}

/**
 * The mailbox's labels the person made (folders, on a server that is not Gmail), sorted: not
 * INBOX, not the system ones. Ask at each fetch to search every label under a parent
 * (`Work/…`), so a label the person adds is found with no change anywhere.
 */
export async function listTabMailLabelsOrch(tab: string): Promise<string[]> {
  return needBridge().tabMailLabels(tab)
}

/**
 * Marks messages a fetch gave: `read: true` or `false`, and/or `label` (Gmail only; a label of
 * the person's own, made if missing; system labels are refused). `unlabel`, only beside `label`,
 * swaps: that label comes off once the new one is on. Returns which ids were found.
 */
export async function markTabMailOrch(tab: string, ids: string[], change: { read?: boolean; label?: string; unlabel?: string }): Promise<{ marked: string[]; missing: string[] }> {
  if (!ids.length) return { marked: [], missing: [] }
  if (change.unlabel !== undefined && change.label === undefined) throw new Error('A label comes off only in exchange for another: give the label to add too.')
  if (change.read === undefined && change.label === undefined) throw new Error('Say what to mark: read, a label, or both.')
  return needBridge().tabMailMark(tab, { ids, ...change })
}
