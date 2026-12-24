import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { blankSecretsBlock, problemPageBlock, problemTextBlock, splitProblemBlock, toldProblemBlock } from '../electron/src/lego_blocks/problemTextBlock'
import { cleanProblemFolderBlock, createProblemStoreBlock, KEEP_BYTES_BLOCK } from '../electron/src/lego_blocks/problemStoreBlock'
import { findMacCrashBlock, judgeLastRunBlock } from '../electron/src/lego_blocks/lastRunBlock'
import { TOLD_ERROR_BLOCK } from '@/services/lego_blocks/units/tellMainOfErrorBlock'

/** Made up, in the form of the real ones, and put together here so that no scanner takes them for real. */
const L = 'aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY3zA5bC7d'
const SECRETS: Array<[string, string, string]> = [
  ['an Anthropic key', `401 for key sk-ant-${'api03'}-${L}`, L],
  ['an OpenAI key', `Incorrect API key provided: sk-proj-${L}.`, L],
  ['a GitHub token', `fatal: ghp_${L.slice(0, 36)} was refused`, L.slice(0, 20)],
  ['a fine-grained GitHub token', `github_pat_11ABCDEFG0${L}`, L.slice(0, 20)],
  ['a Slack token', `xoxb-123456789012-${L}`, L.slice(0, 20)],
  ['an AWS key', `AccessDenied: AKIA${'IOSFODNN7EXAMPLE'}`, 'IOSFODNN7'],
  ['a Google key', `key AIza${L} not valid`, L.slice(0, 20)],
  ['a Telegram bot', `https://api.telegram.org/bot123456789:AAH${L.slice(0, 32)}/sendMessage failed`, L.slice(0, 20)],
  ['a signed token', `jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.${L}`, 'eyJzdWIi'],
  ['a header', `Authorization: Bearer ${L}`, L],
  ['a basic header', '{"authorization":"Basic YWRhOmxvdmVsYWNl"}', 'YWRhOmxvdmVsYWNl'],
  ['a password in JSON', '{"user":"ada","password":"correct horse, battery"}', 'horse'],
  ['a password cut short', '{"password":"correct horse', 'horse'],
  ['a password in words', 'the password is Lovelace1815', 'Lovelace1815'],
  ['a setting', 'MAIL_PASSWORD=hunter2 API_KEY=abc', 'hunter2'],
  ['a cookie', 'cookie: sid=s3cr3tvalue', 's3cr3tvalue'],
  ['a password in an address', 'connect postgres://ada:lovelace@db.local/x', 'lovelace'],
  ['an address\'s query', 'GET https://example.org/a?user=ada&code=4%2F0Axy#access_token=abcdef', 'ada'],
  ['a sign-in code', 'Your verification code is 493 021', '493'],
  ['a sign-in code with a dash', 'login code: WDJB-MJHT', 'WDJB'],
  ['a private key', `-----BEGIN RSA PRIVATE KEY-----\nMIIEow${L}\n-----END RSA PRIVATE KEY-----`, 'MIIEow'],
  ['a private key cut short', `-----BEGIN PRIVATE KEY-----\nMIIEow\nIBAAK`, 'IBAAK'],
  ['something long drawn by lot', `state ${'f00dba11'.repeat(5)} unknown`, 'f00dba11f00d'],
]

describe('what is blanked before it is written', () => {
  it.each(SECRETS)('%s', (_name, text, secret) => {
    expect(text).toContain(secret)
    expect(blankSecretsBlock(text)).not.toContain(secret)
    expect(problemTextBlock(text, 4000)).not.toContain(secret)
    expect(problemTextBlock(text, 4000, true)).not.toContain(secret)
  })

  it('leaves an error readable', () => {
    for (const text of [
      'TypeError: Cannot read properties of undefined (reading "title")',
      'ENOENT: no such file or directory, open "Projects/garden-plan-2026-12-23.md"',
      'Request failed with code 404 at step 12 of 5000',
      'at renderRow (index-DkT3x9aQ.js:12:3456)',
      'https://example.org/a/b.html was refused',
    ]) expect(problemTextBlock(text, 4000)).toBe(text)
  })

  it('names no account, no control characters, and is held to its length', () => {
    expect(problemTextBlock('open /Users/ada/Notes/x.md', 100)).toBe('open ~/Notes/x.md')
    expect(problemTextBlock('one\u001b[31m two\u202e\u0000\r\nthree', 100)).toBe('one[31m two / three')
    expect(problemTextBlock('a\r\nb\u2028c', 100, true)).toBe('a\nb\nc')
    expect(problemTextBlock('x '.repeat(50_000), 100)).toHaveLength(101)
  })

  it('does not leave half a key where a very long text is cut', () => {
    const text = `${'word '.repeat(3998)}sk-ant-api03-${L}`
    expect(problemTextBlock(text, 30_000)).not.toContain('sk-ant')
  })

  it('takes no longer than a moment, whatever it is given', () => {
    const started = performance.now()
    for (const text of ['a'.repeat(1e6), '"password":"\\'.repeat(5000), '?a='.repeat(9000), '-----BEGIN KEY-----'.repeat(2000), 'token'.repeat(8000), 'code '.repeat(8000), 'a1'.repeat(50_000)]) problemTextBlock(text, 1000)
    expect(performance.now() - started).toBeLessThan(3000)
  })

  it('knows the page without what was opened on it', () => {
    expect(problemPageBlock('ltm-app://-/index.html#/thinking-space?file=My%20secret%20note.md')).toBe('/thinking-space')
    expect(problemPageBlock('http://localhost:5173/thinking-space/#/')).toBe('/')
    expect(problemPageBlock(undefined)).toBe('')
  })

  it('tells what an error says from where it was', () => {
    expect(splitProblemBlock('TypeError: no\n    at a (x.js:1:2)\n    at b')).toEqual({ message: 'TypeError: no', stack: '    at a (x.js:1:2)\n    at b' })
    expect(splitProblemBlock('Only words')).toEqual({ message: 'Only words', stack: '' })
    const told = (message: string, stack?: string) => toldProblemBlock(JSON.stringify({ message, stack }))
    expect(told('no', 'TypeError: no\n    at a')).toEqual({ message: 'TypeError: no', stack: '    at a' })
    expect(told('The note was not saved', 'Error: EACCES\n    at a')).toEqual({ message: 'The note was not saved (Error: EACCES)', stack: '    at a' })
    expect(told('Only words')).toEqual({ message: 'Only words', stack: '' })
  })
})

describe('the files', () => {
  let folder = ''
  let now = new Date(2026, 11, 23, 14, 0, 0)
  const later = (ms: number) => { now = new Date(now.getTime() + ms) }
  const open = () => createProblemStoreBlock({ folder, version: '9.9.9', now: () => now })
  const today = () => readFileSync(join(folder, 'errors-2026-12-23.txt'), 'utf8')
  beforeEach(() => { folder = join(mkdtempSync(join(tmpdir(), 'problems-')), 'Look'); now = new Date(2026, 11, 23, 14, 0, 0) })
  afterEach(() => { rmSync(join(folder, '..'), { recursive: true, force: true }) })

  it('writes an error once, with a count, for this person alone', () => {
    const store = open()
    expect(store.note({ from: 'main', page: '/home', message: 'TypeError: no', stack: '  at a\n  at b' })).toBe(true)
    for (let i = 0; i < 999; i += 1) { later(1000); expect(store.note({ from: 'main', message: 'TypeError: no', stack: '  at a' })).toBe(false) }
    store.writeDay()
    expect(today()).toBe('14:00:00  9.9.9  /home  TypeError: no  (1000 times, last 14:16:39)\n    at a\n    at b\n')
    expect(statSync(folder).mode & 0o777).toBe(0o700)
    expect(statSync(join(folder, 'errors-2026-12-23.txt')).mode & 0o777).toBe(0o600)
    expect(readdirSync(folder)).toEqual(['errors-2026-12-23.txt'])
  })

  it('counts an uncaught error once, though the console says it and the page tells it', () => {
    const store = open()
    for (let i = 0; i < 3; i += 1) {
      store.note({ from: 'console', message: 'Uncaught TypeError: no', place: 'index.js:3' })
      later(5)
      store.note({ from: 'page', message: 'no', stack: 'at real (index.js:3)' })
      later(5000)
    }
    store.writeDay()
    expect(today()).toBe('14:00:00  9.9.9  main  Uncaught TypeError: no  (3 times, last 14:00:10)\n    at real (index.js:3)\n')
  })

  it('keeps what an earlier run of the day wrote', () => {
    const first = open(); first.note({ from: 'main', message: 'one' }); first.writeDay()
    const second = open(); second.note({ from: 'main', message: 'two' }); second.writeDay()
    expect(today().split('\n').filter(Boolean)).toEqual(['14:00:00  9.9.9  main  one', '14:00:00  9.9.9  main  two'])
  })

  it('starts a new file at midnight and leaves the old one whole', () => {
    const store = open(); store.note({ from: 'main', message: 'one' })
    later(12 * 3600_000); store.note({ from: 'main', message: 'two' }); store.writeDay()
    expect(today()).toContain('one')
    expect(readFileSync(join(folder, 'errors-2026-12-24.txt'), 'utf8')).toContain('two')
  })

  it('holds a flood of different errors to a few hundred lines, and says so', () => {
    const store = open()
    for (let i = 0; i < 20_000; i += 1) store.note({ from: 'console', message: `Error number ${i} ${'x'.repeat(2000)}`, stack: `at ${'y'.repeat(5000)}` })
    store.writeDay()
    expect(statSync(join(folder, 'errors-2026-12-23.txt')).size).toBeLessThan(2.2 * 1024 * 1024)
    expect(today()).toMatch(/\(\d+ more were not written: too many in one day\)\n$/)
  })

  it('is silent when it cannot write', () => {
    writeFileSync(folder, 'a file in its place')
    const store = open()
    expect(() => { store.note({ from: 'main', message: 'one' }); store.writeDay(); store.clean(); store.report('app', now, 'x', []); store.endRun() }).not.toThrow()
    expect(store.latest(5)).toEqual([])
  })

  it('writes nothing through a link', () => {
    const real = join(folder, '..', 'elsewhere'); mkdirSync(real); writeFileSync(join(real, 'x.txt'), 'mine')
    symlinkSync(real, folder)
    const store = open(); store.note({ from: 'main', message: 'one' }); store.writeDay()
    expect(readdirSync(real)).toEqual(['x.txt'])
    rmSync(folder); mkdirSync(folder)
    symlinkSync(join(real, 'x.txt'), join(folder, 'errors-2026-12-23.txt'))
    const next = open(); next.note({ from: 'main', message: 'two' }); next.writeDay()
    expect(readFileSync(join(real, 'x.txt'), 'utf8')).toBe('mine')
    expect(today()).not.toContain('mine')
  })

  it('puts the end of the log into a crash report', () => {
    const store = open()
    for (let i = 0; i < 80; i += 1) store.note({ from: 'main', message: `error ${i} in ${i % 7}` })
    const name = store.report('page', now, 'The window stopped', [['Why', 'password=hunter2'], ['Memory', '12 MB']])
    const text = readFileSync(join(folder, name!), 'utf8')
    expect(name).toBe('crash-2026-12-23-140000-page.txt')
    expect(text).toContain('Memory: 12 MB')
    expect(text).not.toContain('hunter2')
    expect(text).toContain('error 79')
    expect(text).not.toContain('error 29 ')
    expect(store.report('page', now, 'Again', [])).toBe('crash-2026-12-23-140000-page-2.txt')
    expect(store.latest(1)[0]).toMatchObject({ kind: 'page', title: 'Again', at: '2026-12-23T14:00:00' })
  })

  it('does not count how the last run ended, and a day with nothing else had no errors', () => {
    const store = open()
    store.note({ from: 'main', message: 'The last run was stopped and the app replaced by another build. Not an error.' })
    store.note({ from: 'main', page: '/settings', message: 'Heavy for 10 minutes: 985 MB (main 150, graphics 500, page 300, other 35). Not an error.' })
    store.writeDay()
    expect(store.latest(5)).toEqual([])
    expect(today()).toContain('Not an error.')
    store.note({ from: 'page', page: '/', message: 'Could not read x. Not an error.' })
    store.writeDay()
    expect(store.latest(5)).toMatchObject([{ kind: 'errors', title: '1 error' }])
  })

  it('clears what is older than 14 days, then the oldest over 10 MB, and nothing it did not make', () => {
    mkdirSync(folder)
    const put = (name: string, size = 1) => writeFileSync(join(folder, name), 'x'.repeat(size))
    put('errors-2026-12-08.txt'); put('crash-2026-12-08-101010-app.txt'); put('errors-2026-12-09.txt')
    put('errors-2026-12-20.txt', 6 * 1024 * 1024); put('crash-2026-12-21-101010-app.txt', 5 * 1024 * 1024); put('errors-2026-12-22.txt', 1024)
    put('errors-2026-12-23.txt.12.tmp'); put('my-errors-2020-01-01.txt'); put('errors-2020-01-01.txt.bak'); put('notes.txt', KEEP_BYTES_BLOCK)
    const outside = join(folder, '..', 'outside.txt'); writeFileSync(outside, 'mine')
    symlinkSync(outside, join(folder, 'errors-2020-01-01.txt'))
    utimesSync(join(folder, 'errors-2026-12-22.txt'), 0, 0)
    cleanProblemFolderBlock(folder, now)
    expect(readdirSync(folder).sort()).toEqual(['crash-2026-12-21-101010-app.txt', 'errors-2020-01-01.txt', 'errors-2020-01-01.txt.bak', 'errors-2026-12-22.txt', 'my-errors-2020-01-01.txt', 'notes.txt'].sort())
    expect(lstatSync(join(folder, 'errors-2020-01-01.txt')).isSymbolicLink()).toBe(true)
    expect(existsSync(outside)).toBe(true)
  })

  it('closes a folder others could read', () => {
    mkdirSync(folder, { mode: 0o755 }); chmodSync(folder, 0o755); open()
    expect(statSync(folder).mode & 0o777).toBe(0o700)
  })
})

describe('how the last run ended', () => {
  const at = Date.parse('2026-12-23T11:45:39Z')
  const run = { pid: 1457, startedAt: at, bootedAt: at - 1e7, version: '1', build: 'a' }
  const now = { bootedAt: run.bootedAt, build: 'a' }
  const crash = { at: new Date(at), why: 'SIGSEGV' }
  it('is judged by its mark, and called a crash only when macOS saw one', () => {
    expect(judgeLastRunBlock(null, now, null).end).toBe('fine')
    expect(judgeLastRunBlock({ ...run, isQuitting: true }, now, null).end).toBe('fine')
    expect(judgeLastRunBlock(run, { ...now, bootedAt: at }, null).end).toBe('with-the-mac')
    expect(judgeLastRunBlock(run, { ...now, build: 'b' }, null).end).toBe('replaced')
    expect(judgeLastRunBlock(run, now, null).end).toBe('stopped')
    expect(judgeLastRunBlock(run, { bootedAt: at, build: 'b' }, crash).end).toBe('crashed')
  })
  it('finds the report macOS wrote about this very run', () => {
    const folder = mkdtempSync(join(tmpdir(), 'ips-'))
    const report = (pid: number, launch: string, type = '309') => `{"app_name":"Look","bug_type":"${type}"}\n{\n  "captureTime" : "2026-12-23 17:20:40.0091 +0530",\n  "pid" : ${pid},\n  "procLaunch" : "${launch}",\n  "exception" : {"codes":"0x1","type":"EXC_BAD_ACCESS","signal":"SIGSEGV"},\n  "termination" : {"code":11,"indicator":"Segmentation fault: 11"},\n${'x'.repeat(100_000)}`
    try {
      writeFileSync(join(folder, 'other.ips'), report(99, '2026-12-23 17:15:39.8348 +0530'))
      writeFileSync(join(folder, 'reused.ips'), report(1457, '2026-12-23 19:15:39.8348 +0530'))
      writeFileSync(join(folder, 'hang.ips'), report(1457, '2026-12-23 17:15:39.8348 +0530', '298'))
      expect(findMacCrashBlock(folder, run)).toBeNull()
      writeFileSync(join(folder, 'Look.ips'), report(1457, '2026-12-23 17:15:39.8348 +0530'))
      expect(findMacCrashBlock(folder, run)).toEqual({ at: new Date('2026-12-23T11:50:40Z'), why: 'Segmentation fault: 11, EXC_BAD_ACCESS, SIGSEGV' })
      expect(findMacCrashBlock(join(folder, 'none'), run)).toBeNull()
    } finally { rmSync(folder, { recursive: true, force: true }) }
  })
})

it('the page and main agree on the words that mark a told error', () => {
  expect(readFileSync(join(__dirname, '../electron/src/lego_blocks/problemsBlock.ts'), 'utf8')).toContain(`= '${TOLD_ERROR_BLOCK}'`)
})
