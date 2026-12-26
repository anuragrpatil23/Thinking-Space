#!/usr/bin/env node
// ⚠ SECURITY-CRITICAL: runs by itself in everybody's copy (docs/contracts/SECURITY.md).
// Is there news on what this person shared with Thinking Space? Asked once a day as a Claude Code session starts
// (.claude/settings.json), so that nobody has to think of it. It prints nothing when there is none, so it costs an AI
// nothing then. What it prints an AI reads as if its person had said it, so no word of a stranger's is ever in it: not of
// an answer, and a title only where the person wrote it. Anybody can name them in an issue: that is no news.
// `npm run -s shared:news` asks now. What to do with it: docs/workflows/share-an-idea.md.
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const REPO = 'anuragrpatil23/Thinking-Space'
const STATE = join(homedir(), '.thinking-space', 'shared-news.json')
const HOUR = 3_600_000
const EVERY = 20 * HOUR
/** The first time: as far back as somebody may have waited. */
const FIRST = 30 * 24 * HOUR

/** As many as somebody wants to hear of at once; the newest come first. */
const MOST = 6

const plain = title => [...title.replace(/\s+/g, ' ')].filter(letter => letter >= ' ').join('').slice(0, 90)

/** What is new since then on what they wrote or answered: answers by others, and what was closed. */
export function newsOf(issues, since, me) {
  return issues.flatMap(({ number, title, author, closedAt, stateReason, comments }) => {
    const isOwn = author?.login === me
    if (!isOwn && !comments.some(one => one.author?.login === me)) return []
    const answers = comments.filter(one => one.author?.login !== me && Date.parse(one.createdAt) > since).length
    const closed = closedAt && Date.parse(closedAt) > since ? (stateReason === 'COMPLETED' ? 'done' : 'closed, not planned') : ''
    const said = [closed, answers > 0 ? `${answers} new ${answers === 1 ? 'answer' : 'answers'}` : ''].filter(Boolean).join(', ')
    return said ? [`- #${number}${isOwn ? ` "${plain(title)}"` : ', which they answered'}: ${said}`] : []
  })
}

export function wordsOf(news) {
  if (news.length === 0) return ''
  return ['News on what this person shared with Thinking Space. Tell them once, in plain words (docs/workflows/share-an-idea.md, step 5):', ...news.slice(0, MOST), ...(news.length > MOST ? [`- and ${news.length - MOST} more`] : []), `Read one: gh issue view <number> -R ${REPO} --comments`].join('\n')
}

/** `gh` answers a list of arguments; `state` is what the last time left. Null: it is too soon. */
export async function askNews({ gh, state, now, isAsked = false }) {
  if (!isAsked && now - (state.triedAt ?? 0) < EVERY) return null
  const next = { ...state, triedAt: now }
  try {
    const me = (await gh(['api', 'user', '-q', '.login'])).trim()
    // The owner has every one of them, and hears of them elsewhere.
    if (me === REPO.split('/')[0]) return { state: next, words: '' }
    const since = state.askedAt ?? now - FIRST
    const day = new Date(since).toISOString().slice(0, 10)
    const found = await gh(['issue', 'list', '-R', REPO, '--state', 'all', '--search', `involves:${me} updated:>=${day}`, '-L', '30', '--json', 'number,title,author,closedAt,stateReason,comments'])
    return { state: { ...next, askedAt: now }, words: wordsOf(newsOf(JSON.parse(found), since, me)) }
  } catch {
    // No gh, not signed in, no network: nothing to say, and tomorrow is soon enough.
    return { state: next, words: '' }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const run = promisify(execFile)
  let state = {}
  try { state = JSON.parse(readFileSync(STATE, 'utf8')) } catch { /* the first time */ }
  const isAsked = process.argv.includes('--now')
  const answer = await askNews({ gh: async args => (await run('gh', args, { timeout: 6000 })).stdout, state, now: Date.now(), isAsked })
  if (answer) {
    try { mkdirSync(dirname(STATE), { recursive: true }); writeFileSync(STATE, JSON.stringify(answer.state)) } catch { /* it asks again next time */ }
    if (answer.words) console.log(answer.words)
    else if (isAsked) console.log('No news, or GitHub could not be asked (gh auth status).')
  }
}
