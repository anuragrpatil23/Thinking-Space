// A made-up vault and home of the size a real one reached (measured 2026-12-24, sizes only): 29,000 notes
// and 1.4 GB of text, two thirds of it mirrored AI transcripts, and beside it Claude Code's own transcripts,
// a few of them hundreds of megabytes and written to minutes ago. On the 5,000 small notes of "lived" the
// page held 48 MB; on this it is what a person with years of notes sees. `weigh --vault real`.
//
// Written straight to disk (3 GB is too much to hold), in the look:app cache, never committed. All words
// are made up; the same files come out every time.
import { closeSync, mkdirSync, openSync, utimesSync, writeFileSync, writeSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { makeFixtureVault } from '../look/fixtureVault.mjs'

const MB = 1e6
const WORDS = 'moon crater orbit dust tide rover signal harbour window garden letter paper engine valley river stone market music winter summer bridge copper lantern harvest pattern method result question answer reason measure theory volume margin ledger'.split(' ')
const seeded = (seed) => { let s = seed; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648 }
const DAY = 86_400_000

/** The sessions somebody is in the middle of: written to just before each start. In MB, largest first. */
const BUSY_MB = [467, 146, 60, 30, 20, 12, 8, 5]
/** A busy week with agents: so many sessions on each of the last four days, today last (real: 106, 311, 459, 211). */
const WEEK = [100, 300, 400, 100]
const WEEK_FROM = 2000
/** Mirrored transcripts that changed since the app was last open. */
const CHANGED_MIRRORS = 10

const id = (n) => `${String(10_000_000 + n).slice(-8)}-0000-4000-8000-${String(n).padStart(12, '0')}`
/** Twelve projects over the years, sixty in a busy week. */
const placeOf = (n) => (n >= WEEK_FROM ? n % 60 : n % 12)
const nativePath = (home, n) => join(home, '.claude', 'projects', `-made-up-place-${placeOf(n)}`, `${id(n)}.jsonl`)
const mirrorPath = (n) => `ai-activity/raw-sessions/claude-code/2026-${String(1 + (n % 11)).padStart(2, '0')}-${String(1 + (n % 27)).padStart(2, '0')}_${id(50_000 + n).slice(0, 8)}.md`

/** Text of about `size` bytes, cut from one long made-up page. A dash and an arrow in it, as nearly every transcript has:
 *  one such letter makes V8 keep the whole string in two bytes a letter. */
function pages(rnd) {
  let long = ''
  while (long.length < 3 * MB) long += `${Array.from({ length: 12 }, () => WORDS[Math.floor(rnd() * WORDS.length)]).join(' ')}${rnd() < 0.02 ? ' — so → ' : '.'}${rnd() < 0.2 ? '\n' : ' '}`
  return (size) => {
    const out = []
    for (let left = Math.round(size); left > 0;) { const n = Math.min(left, 2 * MB); const at = Math.floor(rnd() * (long.length - n)); out.push(long.slice(at, at + n)); left -= n }
    return out.join('')
  }
}

/** One Claude Code transcript, line kinds and sizes as in real ones: many small records, a few very long tool results. */
function writeNative(path, n, bytes, rnd, text, endsAt) {
  mkdirSync(dirname(path), { recursive: true })
  const file = openSync(path, 'w')
  const turns = Math.max(3, Math.round(bytes / 60_000))
  let written = 0
  for (let turn = 0; turn < turns; turn++) {
    const base = (part) => ({ sessionId: id(n), cwd: `/made/up/place-${placeOf(n)}`, uuid: `${id(n).slice(0, 8)}-${String(turn).padStart(4, '0')}-4000-8000-${String(part).padStart(12, '0')}`, timestamp: new Date(endsAt - (turns - turn) * 45_000 + part * 1000).toISOString() })
    const lines = [
      ...(turn % 6 === 0 ? [{ ...base(0), type: 'user', message: { role: 'user', content: `Go on with part ${turn}. ${text(300 + rnd() * 1500)}` } }] : []),
      { type: 'custom-title', sessionId: id(n), customTitle: `made-up ${n}` }, { type: 'mode', sessionId: id(n), mode: 'normal' },
      { ...base(1), type: 'api-request', body: text(rnd() * 9000) },
      { ...base(2), type: 'assistant', requestId: `r${n}-${turn}`, message: { role: 'assistant', model: 'claude-opus-5-6', content: [{ type: 'thinking', thinking: text(2500) }], usage: { input_tokens: 10, output_tokens: 90, cache_read_input_tokens: 9000 } } },
      { ...base(3), type: 'assistant', requestId: `r${n}-${turn}`, message: { role: 'assistant', model: 'claude-opus-5-6', content: [{ type: 'tool_use', id: `t${n}-${turn}`, name: turn % 5 ? 'Read' : 'Edit', input: { file_path: `/made/up/place-${n % 12}/part ${turn % 40}.md` } }], usage: { input_tokens: 10, output_tokens: 400, cache_read_input_tokens: 9000 } } },
    ].map((each) => JSON.stringify(each)).join('\n')
    const rest = Math.max(200, (bytes - written) / (turns - turn) - lines.length)
    // Most results are short, one in thirty is a picture or a long file: the same total.
    const result = turn === turns - 1 ? rest : rest * (turn % 30 === 29 ? 12 : 0.6)
    written += writeSync(file, `${lines}\n${JSON.stringify({ ...base(4), type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `t${n}-${turn}`, content: text(Math.min(result, 6 * MB)) }] } })}\n`)
  }
  closeSync(file)
  utimesSync(path, endsAt / 1000, endsAt / 1000)
}

const mirrorText = (n, bytes, text) => {
  const parts = Math.max(1, Math.round(bytes / 9000))
  return `# Claude Code Session — ${id(50_000 + n)}\n_Last saved: 2026-${String(1 + (n % 11)).padStart(2, '0')}-${String(1 + (n % 27)).padStart(2, '0')}T14-59-21_\n\n${Array.from({ length: parts }, (_, i) => `---\n## ${i % 3 ? 'Assistant' : 'User'}\n${text(bytes / parts)}\n`).join('\n')}`
}

/** Sizes with this middle and this ninth tenth, as the real files are spread. */
const spread = (rnd, middle, tenth, most) => { const z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.283 * rnd()); return Math.min(most, middle * (tenth / middle) ** (z / 1.28)) }

export function writeRealVault({ vault, home, now = Date.now() }) {
  const rnd = seeded(31)
  const text = pages(rnd)
  const old = now - 40 * DAY
  const made = new Set()
  const put = (path, body, at = old) => {
    const full = join(vault, path)
    if (!made.has(dirname(full))) { mkdirSync(dirname(full), { recursive: true }); made.add(dirname(full)) }
    writeFileSync(full, body)
    utimesSync(full, at / 1000, at / 1000)
  }
  for (const file of makeFixtureVault('lived')) put(file.path, file.base64 ? Buffer.from(file.base64, 'base64') : file.text)
  const links = () => Array.from({ length: Math.floor(rnd() * 4) }, () => `[[Leaf ${Math.floor(rnd() * 21_000)}]]`).join(' ')
  for (let n = 0; n < 21_000; n++) put(`Shelves/${n % 40}/${WORDS[n % 35]} ${n % 1500}/Leaf ${n}.md`, `---\nuuid: ${id(n)}\ntitle: Leaf ${n}\ntags: [${WORDS[n % 7]}, ${WORDS[n % 31]}]\ncreated: 2026-0${1 + (n % 9)}-11\n---\n# Leaf ${n}\n\n${text(spread(rnd, 1700, 31_000, 2 * MB))}\n\n${links()}\n`, now - (n % 900) * DAY / 4)
  // Three notes over the size the index takes in.
  for (const [n, size] of [20, 33, 33].entries()) put(`Shelves/Long ${n}.md`, `# Long ${n}\n\n${text(size * MB)}`)
  for (let n = 0; n < 1300; n++) put(mirrorPath(n), mirrorText(n, n ? spread(rnd, 223_000, 1_270_000, 12 * MB) : 17 * MB, text))
  for (let n = 0; n < 820; n++) put(`ai-activity/raw-sessions/codex/2026-05-${String(1 + (n % 27)).padStart(2, '0')}_${id(60_000 + n).slice(0, 8)}.md`, mirrorText(10_000 + n, spread(rnd, 60_000, 700_000, 8 * MB), text))
  for (const [n, size] of [52, 28, 19, 12, 9].entries()) put(`ai-activity/raw-sessions/export-${n}.json`, JSON.stringify({ made: 'up', text: text(size * MB) }))
  for (let n = 0; n < 5000; n++) put(`Tables/${n % 60}/List ${n}.csv`, `name,number\n${WORDS[n % 35]},${n}\n`)
  for (let n = 0; n < 2000; n++) put(`Pictures/${n % 30}/Picture ${n}.jpg`, Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==', 'base64'))

  BUSY_MB.forEach((size, n) => writeNative(nativePath(home, n), n, size * MB, rnd, text, now))
  for (let n = 100; n < 1500; n++) writeNative(nativePath(home, n), n, spread(rnd, 300_000, 2_500_000, 25 * MB), rnd, text, now - (1 + (n % 60)) * DAY)
  let at = WEEK_FROM
  WEEK.forEach((count, i) => {
    const isToday = i === WEEK.length - 1
    for (let k = 0; k < count; k++, at++) writeNative(nativePath(home, at), at, isToday ? spread(rnd, 2 * MB, 9 * MB, 40 * MB) : spread(rnd, 250_000, 1_500_000, 9 * MB), rnd, text, now - (WEEK.length - 1 - i) * DAY - k * (isToday ? 60_000 : 150_000))
  })
  writeFileSync(join(home, '.claude', 'history.jsonl'), `${Array.from({ length: 26_000 }, (_, i) => JSON.stringify({ display: text(150 + (i % 160)), timestamp: now - (26_000 - i) * 300_000, project: `/made/up/place-${i % 12}`, sessionId: id(100 + (i % 1400)) })).join('\n')}\n`)
}

/** Before a start: the busy sessions and some mirrored ones were written to while the app was closed. */
export function touchBusy({ vault, home }) {
  const at = Date.now() / 1000 - 5
  BUSY_MB.forEach((_, n) => utimesSync(nativePath(home, n), at, at))
  for (let n = 1; n <= CHANGED_MIRRORS; n++) utimesSync(join(vault, mirrorPath(n)), at, at)
}
