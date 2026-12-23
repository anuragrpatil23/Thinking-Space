// Signing in to GitHub as the sessions' bot, and the note that wakes a session
// when it is answered. Node only, for `thinkspc threads`.
//
// ⚠ The bot's key is read from the folder chosen in Settings and goes nowhere:
// it signs a pass that is good for nine minutes, and GitHub answers that with a
// token good for an hour, for issues in one repository. No error text here
// carries any of the three.

import { createSign } from 'node:crypto'
import * as fs from 'node:fs'
import * as path from 'node:path'

const API = 'https://api.github.com'
const TIMEOUT_MS = 30_000

export type ThreadsFetchBlock = (url: string, init: RequestInit) => Promise<Response>

const readJson = (file: string): Record<string, unknown> | null => {
  try { return JSON.parse(fs.readFileSync(file, 'utf-8')) as Record<string, unknown> } catch { return null }
}
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [])
/** The most earlier sessions, or names, one note keeps. */
const MOST_BEFORE = 20
function saveJson(file: string, value: unknown): void {
  const temp = `${file}.${process.pid}.part`
  fs.writeFileSync(temp, JSON.stringify(value), { encoding: 'utf-8', mode: 0o600 })
  fs.renameSync(temp, file)
}

export async function askGithubBlock(fetchFrom: ThreadsFetchBlock, token: string, method: string, below: string, body?: unknown): Promise<unknown> {
  let response: Response
  try {
    response = await fetchFrom(`${API}/${below}`, {
      method,
      // Following a redirect could carry the token to another site.
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'Thinking-Space' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Error('Could not reach GitHub.')
  }
  // A label that is already off is what was wanted.
  if (method === 'DELETE' && response.status === 404) return null
  const text = await response.text()
  let answer: unknown = null
  try { answer = text ? JSON.parse(text) : null } catch { /* said below, by its status */ }
  const said = answer as null | { message?: unknown; errors?: Array<{ message?: unknown }> }
  // With its status, for who can do without what was asked.
  if (!response.ok) throw Object.assign(new Error(`GitHub refused (${response.status}): ${String(said?.message ?? 'no reason given')}`), { status: response.status })
  if (below === 'graphql' && said?.errors?.length) throw new Error(`GitHub refused: ${String(said.errors[0].message)}`)
  return answer
}

/** A token for the bot. Kept between calls, in the bot's own folder, until it is nearly out. */
export async function threadsBotTokenBlock(folder: string, repo: { owner: string; name: string }, fetchFrom: ThreadsFetchBlock, now: () => number = Date.now): Promise<string> {
  const called = `${repo.owner}/${repo.name}`
  const seconds = Math.floor(now() / 1000)
  const kept = readJson(path.join(folder, 'token.json'))
  if (kept && typeof kept.token === 'string' && kept.repo === called && Number(kept.until) > seconds + 120) return kept.token
  const app = readJson(path.join(folder, 'app.json'))
  let key: string
  try { key = fs.readFileSync(path.join(folder, 'key.pem'), 'utf-8') } catch { key = '' }
  if (!app?.id || !app.installation || !key) throw new Error(`The sessions' bot is not set up on this computer: its app.json and key.pem should be in ${folder} (Settings, Projects).`)
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const pass = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iat: seconds - 60, exp: seconds + 540, iss: String(app.id) })}`
  let signature: string
  try { signature = createSign('RSA-SHA256').update(pass).sign(key, 'base64url') } catch { throw new Error("The bot's key.pem could not be used.") }
  const made = await askGithubBlock(fetchFrom, `${pass}.${signature}`, 'POST', `app/installations/${Number(app.installation)}/access_tokens`,
    // Only this repository and only issues, even if the bot was installed on more.
    { repositories: [repo.name], permissions: { issues: 'write' } }) as null | { token?: unknown }
  if (typeof made?.token !== 'string') throw new Error('GitHub gave the bot no token.')
  saveJson(path.join(folder, 'token.json'), { token: made.token, until: seconds + 3500, repo: called })
  return made.token
}

/**
 * Which name each session answers to, one small file a session in the bot's
 * folder. A hook of the person's own can read them and wake a session when
 * someone in Threads waits for it; it keeps its process beside each, as `.pid`.
 */
export function threadsListenersBlock(folder: string, sessionId: string | undefined, now: () => number = Date.now) {
  const home = path.join(folder, 'sessions')
  const all = (): string[] => {
    try { return fs.readdirSync(home).filter(name => name.endsWith('.json')).map(name => path.join(home, name)) } catch { return [] }
  }
  return {
    /** From now on this session answers to this name. The name moves to the newest session that uses it. */
    register(name: string): void {
      if (!sessionId || !/^[\w-]+$/.test(sessionId)) return
      const mine = path.join(home, `${sessionId}.json`)
      const own = readJson(mine)
      if (own?.name === name) return
      fs.mkdirSync(home, { recursive: true, mode: 0o700 })
      // What a share of the week was used for stays known when its coordinator is opened anew or gets another name.
      const before = texts(own?.before)
      for (const other of all()) {
        const note = other === mine ? null : readJson(other)
        if (note?.name !== name) continue
        before.push(...texts(note.before), path.basename(other, '.json'))
        fs.rmSync(other, { force: true })
      }
      const names = [...texts(own?.names), ...texts([own?.name])]
      saveJson(mine, { name, since: new Date(now()).toISOString().replace(/\.\d+Z$/, 'Z'), seen: [], before: before.slice(-MOST_BEFORE), names: names.slice(-MOST_BEFORE) })
    },
    /** The name this session answers to; null when it never posted or joined. */
    nameOf: (id: string): string | null => { const name = /^[\w-]+$/.test(id) ? readJson(path.join(home, `${id}.json`))?.name : null; return typeof name === 'string' ? name : null },
    /** The sessions that answer to a name or did before, by id. */
    idsOf: (name: string): string[] => all().flatMap((file) => {
      const note = readJson(file)
      return note?.name === name || texts(note?.names).includes(name) ? [path.basename(file, '.json'), ...texts(note?.before)] : []
    }),
    /** Whether a session of that name is open and will be woken. */
    isListening(name: string): boolean {
      return all().filter(file => readJson(file)?.name === name).some((file) => {
        const pid = Number(readJson(file.replace(/\.json$/, '.pid'))?.pid)
        if (!Number.isInteger(pid) || pid < 1) return false
        try { process.kill(pid, 0); return true } catch { return false }
      })
    },
  }
}
