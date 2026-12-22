import { beforeEach, describe, expect, it, vi } from 'vitest'

const { electronMock } = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { mkdtempSync: mk } = require('node:fs') as typeof import('node:fs')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { tmpdir: tmp } = require('node:os') as typeof import('node:os')
  const dir = mk(`${tmp()}/tab-mail-`)
  return {
    electronMock: () => ({
      app: { getPath: () => dir },
      ipcMain: { handle: () => undefined },
      // Stands in for the OS keychain: reversible, but not the plain text.
      safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString: (text: string) => Buffer.from(text, 'utf-8').reverse(),
        decryptString: (bytes: Buffer) => Buffer.from(bytes).reverse().toString('utf-8'),
      },
    }),
  }
})
// The main-process files resolve `electron` from electron/node_modules.
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron/index.js', electronMock)

import {
  cleanTabMailLabelBlock,
  fetchTabMailBlock,
  listTabMailLabelsBlock,
  loginTabMailBlock,
  markTabMailBlock,
  type TabMailClientBlock,
} from '../electron/src/lego_blocks/tabMailBlock'
import { cleanTabMailLoginBlock, forgetTabMailLoginBlock, readTabMailLoginBlock, tabMailStatusBlock } from '../electron/src/lego_blocks/tabMailLoginStoreBlock'

// A made-up mailbox on a fake IMAP server: nothing of anyone's. The rules under test are
// SECURITY.md's "A personal tab's mail".
const PASSWORD = 'abcdefghijklmnop'
const LOGIN = { host: 'imap.gmail.com', address: 'someone@example.com', password: PASSWORD }

const rawMail = (subject: string, attachment?: { name: string; text: string }) => Buffer.from([
  'From: Broker <notes@broker.example>',
  'To: someone@example.com',
  `Subject: ${subject}`,
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="b"',
  '',
  '--b',
  'Content-Type: text/plain; charset=utf-8',
  '',
  `Body of ${subject}`,
  ...(attachment ? ['--b', `Content-Type: application/octet-stream; name="${attachment.name}"`, `Content-Disposition: attachment; filename="${attachment.name}"`, 'Content-Transfer-Encoding: base64', '', Buffer.from(attachment.text).toString('base64')] : []),
  '--b--',
  '',
].join('\r\n'))

// A mail whose plain part says less than its HTML part, as Amazon Pay's does.
const htmlMail = () => Buffer.from([
  'From: Pay <no-reply@pay.example>',
  'Subject: Reward points added',
  'MIME-Version: 1.0',
  'Content-Type: multipart/alternative; boundary="a"',
  '',
  '--a',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Reward points were added to your balance.',
  '--a',
  'Content-Type: text/html; charset=utf-8',
  '',
  '<html><head><style>.x{color:red}</style><script>steal()</script></head><body><p>Reward points were added.</p>',
  '<table><tr><td>Received:</td><td>eGift Card</td></tr><tr><td>Amount</td><td>₹54.00</td></tr></table>',
  '<a href="https://track.example/?id=1">See details</a><img src="https://pixel.example/p.gif"></body></html>',
  '--a--',
  '',
].join('\r\n'))

interface FakeMessage { uid: number; emailId: string; subject: string; source: Buffer; flags: Set<string>; labels: Set<string>; size?: number }

function fakeServer(options: { gmail?: boolean; refuseLogin?: boolean; messages?: FakeMessage[] } = {}) {
  const calls: string[] = []
  const messages = options.messages ?? []
  const boxes: Array<{ path: string; specialUse?: string; flags?: Set<string> }> = [{ path: 'INBOX' }, { path: '[Gmail]', flags: new Set(['\\Noselect']) }, { path: '[Gmail]/All Mail', specialUse: '\\All' }, { path: '[Gmail]/Trash', specialUse: '\\Trash' }, { path: 'Work/BKR' }, { path: 'Work' }, { path: 'Personal/BILLS' }]
  let readOnly = true
  const client: TabMailClientBlock = {
    capabilities: new Map(options.gmail === false ? [] : [['X-GM-EXT-1', true]]),
    async connect() {
      calls.push('connect')
      if (options.refuseLogin) throw Object.assign(new Error(`Invalid credentials for ${PASSWORD}`), { authenticationFailed: true })
    },
    async logout() { calls.push('logout') },
    async list() { return boxes },
    async mailboxOpen(path, open) { readOnly = open.readOnly; calls.push(`open ${path} ${open.readOnly ? 'read-only' : 'read-write'}`) },
    async search(query) {
      calls.push(`search ${JSON.stringify(query)}`)
      if (query.emailId) return messages.filter(m => m.emailId === query.emailId).map(m => m.uid)
      return messages.filter(m => query.seen !== false || !m.flags.has('\\Seen')).map(m => m.uid).reverse()
    },
    async fetchAll(range) {
      return messages.filter(m => range.includes(m.uid)).map(m => ({
        seq: m.uid, uid: m.uid, emailId: options.gmail === false ? undefined : m.emailId, size: m.size ?? m.source.length, flags: m.flags, labels: m.labels,
        internalDate: new Date('2026-12-01T10:00:00Z'),
        envelope: { subject: m.subject, from: [{ name: 'Broker', address: 'notes@broker.example' }] },
      })) as never
    },
    async fetchOne(uid) {
      const m = messages.find(x => String(x.uid) === uid)!
      return { seq: m.uid, uid: m.uid, source: m.source } as never
    },
    async messageFlagsAdd(range, flags, opts) {
      if (readOnly) throw new Error('mailbox is read-only')
      calls.push(`add ${flags.join(',')} to ${range.join(',')}${opts.useLabels ? ' as label' : ''}`)
      for (const m of messages) if (range.includes(m.uid)) for (const f of flags) (opts.useLabels ? m.labels : m.flags).add(f)
      return true
    },
    async messageFlagsRemove(range, flags, opts) {
      if (readOnly) throw new Error('mailbox is read-only')
      calls.push(`remove ${flags.join(',')} from ${range.join(',')}${opts.useLabels ? ' as label' : ''}`)
      for (const m of messages) if (range.includes(m.uid)) for (const f of flags) (opts.useLabels ? m.labels : m.flags).delete(f)
      return true
    },
    async mailboxCreate(path) { calls.push(`create ${path}`); boxes.push({ path }) },
  }
  return { client, calls, connect: () => client }
}

const mailbox = (): FakeMessage[] => [
  { uid: 7, emailId: '1001', subject: 'Contract note 1', source: rawMail('Contract note 1', { name: 'note1.pdf', text: '%PDF-1.4 one' }), flags: new Set<string>(), labels: new Set(['Work/BKR']) },
  { uid: 9, emailId: '1002', subject: 'Dividend', source: rawMail('Dividend'), flags: new Set(['\\Seen']), labels: new Set<string>() },
  { uid: 8, emailId: '1003', subject: 'Statement', source: rawMail('Statement', { name: 'statement.xlsx', text: 'xlsx' }), flags: new Set<string>(), labels: new Set<string>() },
]

describe('fetching a tab\'s mail', () => {
  it('opens All Mail read-only, searches with Gmail\'s own words, and gives attachments as bytes, oldest first', async () => {
    const server = fakeServer({ messages: mailbox() })
    const result = await fetchTabMailBlock(LOGIN, { search: 'has:attachment -label:"USED"', since: '2026-12-01', extensions: ['PDF', '.xlsx'], withText: true }, server.connect)
    expect(server.calls).toContain('open [Gmail]/All Mail read-only')
    expect(server.calls.find(call => call.startsWith('search'))).toContain('"gmraw":"has:attachment -label:\\"USED\\""')
    expect(result.messages.map(m => m.subject)).toEqual(['Contract note 1', 'Statement', 'Dividend'])
    const [first] = result.messages
    expect(first).toMatchObject({ id: '1001', from: 'Broker <notes@broker.example>', labels: ['Work/BKR'], read: false })
    expect(first.attachments.map(a => a.name)).toEqual(['note1.pdf'])
    expect(new TextDecoder().decode(first.attachments[0].bytes)).toBe('%PDF-1.4 one')
    expect(first.text).toContain('Body of Contract note 1')
    expect(server.calls.some(call => call.startsWith('add') || call.startsWith('remove'))).toBe(false)
    expect(server.calls[server.calls.length - 1]).toBe('logout')
  })

  it('leaves out attachments of other kinds, and text unless asked', async () => {
    const server = fakeServer({ messages: mailbox() })
    const result = await fetchTabMailBlock(LOGIN, { extensions: ['zip'] }, server.connect)
    expect(result.messages.flatMap(m => m.attachments)).toEqual([])
    expect(result.messages[0].text).toBeUndefined()
  })

  it('takes at most the limit and 200 MB, says there is more, and names a message too large alone', async () => {
    const messages = mailbox()
    messages[2].size = 150 * 1024 * 1024
    messages[1].size = 120 * 1024 * 1024
    const big = { ...mailbox()[0], uid: 20, emailId: '2000', size: 300 * 1024 * 1024 }
    const server = fakeServer({ messages: [...messages, big] })
    const result = await fetchTabMailBlock(LOGIN, {}, server.connect)
    expect(result.messages.map(m => m.id)).toEqual(['1001', '1003'])
    expect(result.more).toBe(true)
    expect(result.tooLarge).toEqual([{ id: '2000', subject: 'Contract note 1', size: 300 * 1024 * 1024 }])
    expect((await fetchTabMailBlock(LOGIN, { limit: 1 }, fakeServer({ messages: mailbox() }).connect)).more).toBe(true)
  })

  it('on a server that is not Gmail, opens the inbox and searches text', async () => {
    const server = fakeServer({ gmail: false, messages: mailbox() })
    const result = await fetchTabMailBlock({ ...LOGIN, host: 'mail.example.com' }, { search: 'statement' }, server.connect)
    expect(server.calls).toContain('open INBOX read-only')
    expect(server.calls.find(call => call.startsWith('search'))).toContain('"text":"statement"')
    expect(result.messages[0].id).toBe('uid-7')
  })

  it('refuses odd input before connecting', async () => {
    const server = fakeServer()
    await expect(fetchTabMailBlock(LOGIN, { since: '01/12/2026' }, server.connect)).rejects.toThrow('YYYY-MM-DD')
    await expect(fetchTabMailBlock(LOGIN, { search: 'a\r\nb' }, server.connect)).rejects.toThrow('line breaks')
    await expect(fetchTabMailBlock(LOGIN, { limit: 5000 }, server.connect)).rejects.toThrow('limit')
    expect(server.calls).toEqual([])
  })
})

describe('marking a tab\'s mail', () => {
  it('marks read and unread, in a mailbox opened for writing only here', async () => {
    const messages = mailbox()
    const server = fakeServer({ messages })
    expect(await markTabMailBlock(LOGIN, { ids: ['1001', '1003', '9999'], read: true }, server.connect)).toEqual({ marked: ['1001', '1003'], missing: ['9999'] })
    expect(server.calls).toContain('open [Gmail]/All Mail read-write')
    expect(messages[0].flags.has('\\Seen')).toBe(true)
    await markTabMailBlock(LOGIN, { ids: ['1002'], read: false }, server.connect)
    expect(messages[1].flags.has('\\Seen')).toBe(false)
  })

  it('adds a label of the person\'s own, making it once, and nothing else', async () => {
    const messages = mailbox()
    const server = fakeServer({ messages })
    await markTabMailBlock(LOGIN, { ids: ['1001'], label: 'USED IN MY-MONEY' }, server.connect)
    await markTabMailBlock(LOGIN, { ids: ['1003'], label: 'USED IN MY-MONEY' }, server.connect)
    expect(server.calls.filter(call => call.startsWith('create'))).toEqual(['create USED IN MY-MONEY'])
    expect(server.calls.filter(call => call.startsWith('add'))).toEqual(['add USED IN MY-MONEY to 7 as label', 'add USED IN MY-MONEY to 8 as label'])
    expect(messages[0].labels).toEqual(new Set(['Work/BKR', 'USED IN MY-MONEY']))
    expect(server.calls.some(call => call.startsWith('remove'))).toBe(false)
  })

  it('swaps a label: the new one on, then the old one off, on the named messages only', async () => {
    const messages = mailbox()
    messages[2].labels.add('Work/BKR')
    const server = fakeServer({ messages })
    const result = await markTabMailBlock(LOGIN, { ids: ['1001', '9999'], label: 'USED', unlabel: 'Work/BKR' }, server.connect)
    expect(result).toEqual({ marked: ['1001'], missing: ['9999'] })
    expect(server.calls.filter(call => /^(add|remove)/.test(call))).toEqual(['add USED to 7 as label', 'remove Work/BKR from 7 as label'])
    expect(messages[0].labels).toEqual(new Set(['USED']))
    expect(messages[2].labels).toEqual(new Set(['Work/BKR']))
  })

  it('never takes a label off alone, a system one, on another server, or when the new one did not go on', async () => {
    const refused = async (input: object, server = fakeServer({ messages: mailbox() })) => {
      await expect(markTabMailBlock(LOGIN, input, server.connect)).rejects.toThrow()
      expect(server.calls.some(call => call.startsWith('remove'))).toBe(false)
    }
    await refused({ ids: ['1001'], unlabel: 'Work/BKR' })
    await refused({ ids: ['1001'], read: true, unlabel: 'Work/BKR' })
    await refused({ ids: ['1001'], label: 'USED', unlabel: 'used' })
    for (const unlabel of ['INBOX', '\\Inbox', '[Gmail]/All Mail', 'Starred']) await refused({ ids: ['1001'], label: 'USED', unlabel })
    await refused({ ids: ['uid-7'], label: 'USED', unlabel: 'Work/BKR' }, fakeServer({ gmail: false, messages: mailbox() }))
    const failing = fakeServer({ messages: mailbox() })
    failing.client.messageFlagsAdd = async () => false
    await refused({ ids: ['1001'], label: 'USED', unlabel: 'Work/BKR' }, failing)
  })

  it('refuses system labels, which on Gmail would move or delete the message', () => {
    for (const label of ['\\Trash', '\\Inbox', '[Gmail]/Trash', '[Gmail]/Spam', 'INBOX', 'trash', 'Spam', '']) expect(() => cleanTabMailLabelBlock(label), label).toThrow()
    expect(cleanTabMailLabelBlock(' Work/BKR-R ')).toBe('Work/BKR-R')
  })

  it('refuses a label on a server that has none, ids a fetch did not give, and nothing to do', async () => {
    await expect(markTabMailBlock(LOGIN, { ids: ['uid-7'], label: 'X' }, fakeServer({ gmail: false }).connect)).rejects.toThrow('Gmail')
    await expect(markTabMailBlock(LOGIN, { ids: ['1 OR ALL'], read: true }, fakeServer().connect)).rejects.toThrow('ids')
    await expect(markTabMailBlock(LOGIN, { ids: ['1001'] }, fakeServer().connect)).rejects.toThrow('what to mark')
  })
})

describe('a tab\'s mail login', () => {
  beforeEach(async () => { await forgetTabMailLoginBlock('my-money') })

  it('is kept only once it works, and the renderer sees the address, never the password', async () => {
    const status = await loginTabMailBlock('my-money', { address: 'someone@example.com', password: 'abcd efgh ijkl mnop' }, fakeServer().connect)
    expect(status).toEqual({ saved: true, address: 'someone@example.com', host: 'imap.gmail.com' })
    expect(JSON.stringify(await tabMailStatusBlock('my-money'))).not.toContain(PASSWORD)
    expect((await readTabMailLoginBlock('my-money'))?.password).toBe(PASSWORD)
  })

  it('a refused login is not kept, and the error never repeats the password', async () => {
    const error = await loginTabMailBlock('my-money', LOGIN, fakeServer({ refuseLogin: true }).connect).then(() => new Error('kept'), (e: unknown) => e as Error)
    expect(error.message).toBe('The mail server refused this address and password.')
    expect(error.message).not.toContain(PASSWORD)
    expect((await tabMailStatusBlock('my-money')).saved).toBe(false)
  })

  it('refuses a local or numeric host, and an address that is not one', () => {
    for (const host of ['localhost', '127.0.0.1', 'mail.local', 'imap.gmail.com:143']) expect(() => cleanTabMailLoginBlock({ ...LOGIN, host }), host).toThrow()
    expect(() => cleanTabMailLoginBlock({ ...LOGIN, address: 'not an address' })).toThrow()
    expect(cleanTabMailLoginBlock({ address: 'a@b.co', password: 'x' }).host).toBe('imap.gmail.com')
  })
})

describe('a mail\'s text, and what the tab already holds', () => {
  it('gives the HTML part as text, with a figure the plain part leaves out, and no script, style or links', async () => {
    const server = fakeServer({ messages: [{ uid: 3, emailId: '3003', subject: 'Reward points added', source: htmlMail(), flags: new Set(), labels: new Set() }] })
    const [message] = (await fetchTabMailBlock(LOGIN, { withText: true }, server.connect)).messages
    expect(message.text).not.toContain('54.00')
    expect(message.htmlText).toMatch(/Amount\s+₹54\.00/)
    expect(message.htmlText).toMatch(/Received:\s+eGift Card/)
    for (const left of ['steal', 'color:red', 'track.example', 'pixel.example']) expect(message.htmlText).not.toContain(left)
  })

  it('gives htmlText blank for a mail with only a plain part', async () => {
    const [message] = (await fetchTabMailBlock(LOGIN, { withText: true }, fakeServer({ messages: mailbox() }).connect)).messages
    expect(message.htmlText).toBe('')
  })

  it('leaves out messages the tab holds before downloading, and counts more from what is left', async () => {
    const server = fakeServer({ messages: mailbox() })
    const result = await fetchTabMailBlock(LOGIN, { skipIds: ['1001', '1003'], limit: 1 }, server.connect)
    expect(result.messages.map(m => m.id)).toEqual(['1002'])
    expect(result.more).toBe(false)
    await expect(fetchTabMailBlock(LOGIN, { skipIds: ['1 OR ALL'] }, server.connect)).rejects.toThrow('skipIds')
  })

  it('lists the person\'s own labels, not INBOX or the system ones', async () => {
    expect(await listTabMailLabelsBlock(LOGIN, fakeServer().connect)).toEqual(['Personal/BILLS', 'Work', 'Work/BKR'])
  })
})
