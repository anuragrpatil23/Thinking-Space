// `thinkspc threads ...`: how an AI session reads and posts in the person's
// threads repository. A project holds channels, a channel holds quick posts and
// topics, a topic can hold topics; each is an issue nested in the one above. A
// channel carries on; a topic ends when it is settled.
//
// Two rules live here because a session cannot be trusted to keep them itself:
// what the person said never goes on GitHub is refused, and so is a seventh
// session post in a row, so that sessions do not talk on without the person.
//
// A command can fail half way, and is then given again by a session that does
// not know which half was done. So each step looks first: words that are there
// are not posted twice, and the last step is the one that says it is finished.

import { threadStatePageProblemBlock } from '@/services/lego_blocks/units/threadStatePageBlock'
import {
  THREAD_CHANNEL_LABEL_BLOCK, THREAD_MARK_WORDS_BLOCK, THREAD_POST_LIMIT_BLOCK, THREAD_PROJECT_LABEL_BLOCK, isThreadNameBlock, isThreadResultLinkBlock, isThreadDayBlock, isThreadShareBlock, isThreadVaultFileBlock, threadAnsweredBlock, threadGivenBlock, threadStateBlock, isThreadSessionIdBlock, isThreadSittingIdBlock,
  readThreadPostBlock, threadWaitingLabelBlock, threadWorkSpellsBlock, threadWorkersSinceBlock, weekShareInBlock, plainThreadWordsBlock, writeThreadPostBlock,
  type ThreadPostBlock, type ThreadWorkMarkBlock, type ThreadWorkSpellBlock,
} from '../units/threadPostBlock'
import type { ThreadsToolResult, ThreadsToolsBlock } from '../units/threadsCapabilityBlock'
import type { ThreadsSettingsBlock } from '../units/threadsSettingsBlock'
import { createThreadBriefsBlock, type BriefAnswerBlock } from './threadBriefsBlock'
import { weekShareUsedBlock } from '../units/weekShareUsedBlock'

/** Session posts in a row, with nothing from the person, before a topic waits for them. */
const LIMIT = 6
const STARTERS = ['general', 'ideas']
/** GitHub can take a few seconds to list an issue it has just made. */
const WAITS_MS = [2000, 3000]
const PAGES = 40
const PAGE_SIZE = 100
/** The same words by the same session within this are one post, given twice. */
const SAME_POST_MS = 10 * 60_000
/** A share given this lately need not have a reading of the usage yet. */
const FIRST_READING_MS = 15 * 60_000

export interface ThreadsToolsDepsBlock {
  settings: ThreadsSettingsBlock
  /** `settings.repo`, checked. */
  repo: { owner: string; name: string }
  /** One request to api.github.com, as the bot. */
  github: (method: string, below: string, body?: unknown) => Promise<unknown>
  /** Every name each project goes by, the main one first. */
  projects: () => Promise<string[][]>
  sessionId: string | undefined
  listeners: { register: (name: string) => void; isListening: (name: string) => boolean; idsOf: (name: string) => string[] }
  /** Claude Code's usage readings on this computer, newest months. */
  usageLog: () => Promise<string>
  /** What was shown to the person about a topic, kept on this computer only. */
  rounds?: (topic: number) => Promise<Array<{ at: string; by: string; says: string; files: Array<{ name: string }>; answer: { at: string; text: string } | null; folder: string }>>
  /** Keep what a session showed at the end of its turn, from what its hook was given. `topicOf` says which topic it belongs to, `settledAt` when each settled topic was settled. Gives why nothing could be kept, or null. */
  keepRounds?: (given: string, topicOf: RoundTopicBlock, settledAt: () => Promise<Map<number, string>>) => Promise<string | null>
  /** The words of a file on this computer. */
  readFile?: (path: string) => Promise<string>
  /** Whether the vault has a file at this place. */
  hasFile?: (path: string) => Promise<boolean>
  /** Throws when So Far has no line of this key. */
  mustBeLine?: (line: string) => Promise<unknown>
  /** Put a topic, and the time each session was on it, under a line of So Far: the one named, else the one it is under; null for neither. */
  file?: (work: { line?: string; topic: { number: number; title: string }; sessions: Array<{ id: string; since: string; until: string }> }) => Promise<{ title: string } | null>
  now?: () => number
  wait?: (ms: number) => Promise<void>
}

/** The topic a session's round belongs to; null when there is none. `project` is the one its folder is in, `named` the numbers it gave, `remembered` the last one it gave before. Throws when the project stays off GitHub. */
export type RoundTopicBlock = (round: { project: string; sessionId: string; name: string | null; named: number[]; remembered: number | null }) => Promise<{ number: number; isNamed: boolean } | null>

interface Issue { id: number; number: number; title: string; body: string; open: boolean; closedAt: string | null; posts: number; labels: string[]; parent: number | null }
type Known = Map<number, Issue>
type Said = ThreadPostBlock & { body: string; at: string }

/** On a topic that is set aside, so that a list shows it without reading every topic. */
const PAUSED = 'paused'
/** Read by everyone who goes on with a topic, so it is kept short. */
const STATE_AT_MOST = 6_000
const MINUTE = 60_000
/** "1h30m" in ms; null for what is no time, or more than a week. */
function msIn(time: string): number | null {
  const [, hours, minutes] = /^(?:(\d{1,3}) ?h)? ?(?:(\d{1,4}) ?m(?:in)?)?$/i.exec(time.trim()) ?? []
  const ms = (Number(hours ?? 0) * 60 + Number(minutes ?? 0)) * MINUTE
  return ms > 0 && ms <= 7 * 24 * 60 * MINUTE ? ms : null
}
const durationWords = (ms: number): string => {
  const minutes = Math.max(1, Math.round(ms / MINUTE))
  return [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(' ')
}

const slug = (text: string): string => text.trim().toLowerCase().replace(/[\s_]+/g, '-')
const isProject = (issue: Issue): boolean => issue.labels.includes(THREAD_PROJECT_LABEL_BLOCK)
const isChannel = (issue: Issue): boolean => issue.labels.includes(THREAD_CHANNEL_LABEL_BLOCK)
const isTopic = (issue: Issue): boolean => !isProject(issue) && !isChannel(issue)
const inside = (known: Known, number: number): Issue[] => [...known.values()].filter(issue => issue.parent === number).sort((a, b) => a.number - b.number)

function label(issue: Issue, known?: Known): string {
  if (isProject(issue)) return issue.title
  if (!isChannel(issue)) return `${issue.number}. ${issue.title}`
  const home = issue.parent === null ? undefined : known?.get(issue.parent)
  return home ? `#${home.title}/${issue.title}` : `#${issue.title}`
}

export function createThreadsToolsBlock(deps: ThreadsToolsDepsBlock): ThreadsToolsBlock {
  const { settings, repo, github, listeners } = deps
  const wait = deps.wait ?? (ms => new Promise<void>(resolve => { setTimeout(resolve, ms) }))
  const issuesAt = `repos/${repo.owner}/${repo.name}/issues`
  const briefs = createThreadBriefsBlock({ github, issuesAt, wait })
  const person = settings.person || 'the person'
  const waiting = threadWaitingLabelBlock(settings.person)
  const isPerson = (to: string | null | undefined): boolean => Boolean(settings.person) && to?.toLowerCase() === settings.person.toLowerCase()
  const says = (...lines: Array<string | null>): ThreadsToolResult => ({ report: lines.filter(line => line !== null).join('\n') })

  // ── reading ──

  async function issues(): Promise<Known> {
    const known: Known = new Map()
    let after: string | null = null
    for (let page = 0; page < PAGES; page += 1) {
      const answer = await github('POST', 'graphql', {
        query: `query($after: String) { repository(owner: "${repo.owner}", name: "${repo.name}", followRenames: false) { isPrivate issues(first: 100, after: $after) {
          pageInfo { hasNextPage endCursor }
          nodes { number title body state closedAt databaseId parent { number } comments { totalCount } labels(first: 10) { nodes { name } } } } } }`,
        variables: { after },
      }) as { data?: { repository?: null | { isPrivate: boolean; issues: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: Array<{ number: number; title: string; body: string; state: string; closedAt?: string | null; databaseId: number; parent: { number: number } | null; comments: { totalCount: number }; labels: { nodes: Array<{ name: string }> } }> } } } }
      const found = answer.data?.repository
      if (!found) throw new Error(`The sessions' bot cannot see ${settings.repo}.`)
      if (found.isPrivate !== true) throw new Error(`${settings.repo} is public, so nothing is read or posted there. Make it private first.`)
      for (const node of found.issues.nodes) {
        known.set(node.number, {
          id: node.databaseId, number: node.number, title: node.title, body: node.body, open: node.state === 'OPEN', closedAt: node.closedAt ?? null, posts: node.comments.totalCount,
          labels: node.labels.nodes.map(entry => entry.name), parent: node.parent?.number ?? null,
        })
      }
      if (!found.issues.pageInfo.hasNextPage) return known
      after = found.issues.pageInfo.endCursor
    }
    throw new Error('There are more threads than this can read.')
  }

  /** What was said in a thread, oldest first; `from` leaves out the pages before. */
  async function saidIn({ number }: Pick<Issue, 'number'>, from = 1): Promise<Said[]> {
    const said: Said[] = []
    for (let page = from; page < from + PAGES; page += 1) {
      const some = await github('GET', `${issuesAt}/${number}/comments?per_page=${PAGE_SIZE}&page=${page}`) as Array<{ body: string; created_at: string }>
      said.push(...some.map(comment => ({ ...readThreadPostBlock(comment.body), body: comment.body, at: comment.created_at })))
      if (some.length < PAGE_SIZE) break
    }
    return said
  }

  /** A post as it is read here: who, to whom, and the words, without the marks. */
  function shown(body: string, number: number): string {
    const post = readThreadPostBlock(body)
    const brief = post.brief ? `\n(Its brief, ${post.brief.length.toLocaleString('en-US')} characters: thinkspc threads brief ${number})` : post.briefArtifact ? `\n(Its brief is attached: thinkspc threads brief ${number})` : ''
    return `**${post.session ?? person}**${post.to ? ` to: ${post.to}` : ''}\n\n${post.text}${brief}`
  }

  // ── finding a place, and making one ──

  const namedIssue = (known: Known, is: (issue: Issue) => boolean, names: string[], parent: number | null): Issue | undefined =>
    [...known.values()].find(issue => is(issue) && names.includes(slug(issue.title)) && issue.parent === parent)

  /** Every name of the project this one belongs to; a project's main name wins over another's second one. */
  async function namesOf(name: string): Promise<{ names: string[]; isKnown: boolean }> {
    const all = (await deps.projects()).map(names => names.map(slug))
    const found = all.find(names => names[0] === name) ?? all.find(names => names.includes(name))
    return { names: found ?? [name], isKnown: Boolean(found) }
  }

  function refuseWhatIsKeptOff(names: string[]): void {
    const off = (settings.keepOff ?? []).map(slug)
    if (names.some(name => off.includes(name))) throw new Error(`${names[0]} is work that does not go on GitHub.`)
  }

  async function make(title: string, kind: string, body: string, parent: number | null): Promise<Issue> {
    const made = await openIssue({ title, labels: [kind], body }, parent)
    return { id: made.id, number: made.number, title, body, open: true, closedAt: null, posts: 0, labels: [kind], parent }
  }

  async function openIssue(opening: { title: string; body: string; labels: string[] }, parent: number | null): Promise<{ id: number; number: number; html_url: string }> {
    const made = await github('POST', issuesAt, opening) as { id: number; number: number; html_url: string }
    if (parent === null) return made
    try {
      await github('POST', `${issuesAt}/${parent}/sub_issues`, { sub_issue_id: made.id })
    } catch (error) {
      // Outside its place nobody would ever see it, and trying again would make a second one.
      await github('PATCH', `${issuesAt}/${made.number}`, { state: 'closed' }).catch(() => null)
      throw error
    }
    return made
  }

  /** The issue `where` names. A missing channel whose name is in `making` is made, with its project. */
  async function find(known: Known, where: string, making: string[]): Promise<Issue | null> {
    const asked = where.replace(/^#/, '')
    if (/^\d+$/.test(asked)) {
      const found = known.get(Number(asked))
      if (!found) return null
      // A project can be kept off GitHub after it was there.
      const path = new Set<Issue>()
      for (let up: Issue | undefined = found; up && !path.has(up); up = up.parent === null ? undefined : known.get(up.parent)) path.add(up)
      for (const step of path) if (isProject(step)) refuseWhatIsKeptOff((await namesOf(slug(step.title))).names)
      return found
    }
    const [project, ...rest] = slug(asked).split('/')
    const wanted = rest.join('/')
    const { names, isKnown } = await namesOf(project)
    refuseWhatIsKeptOff([...names, project])
    // `ideas`, or any other channel that is in no project.
    const loose = namedIssue(known, issue => isChannel(issue) && issue.open, [project], null)
    if (loose && (wanted === '' || wanted === 'general')) return loose
    const channel = wanted || 'general'
    let home = namedIssue(known, isProject, names, null)
    const found = home && namedIssue(known, isChannel, [channel], home.number)
    if (found || !making.includes(channel)) return found ?? null
    if (!isKnown) throw new Error(`${project} is not one of the projects in Settings.`)
    if (!home) {
      home = await make(names[0], THREAD_PROJECT_LABEL_BLOCK, 'A project. Its channels are inside.', null)
      known.set(home.number, home)
    }
    const made = await make(channel, THREAD_CHANNEL_LABEL_BLOCK, 'Quick posts go here as comments; discussions become topics inside.', home.number)
    known.set(made.number, made)
    return made
  }

  async function look(where: string, making: string[] = []): Promise<{ known: Known; here: Issue }> {
    let known: Known = new Map()
    for (const pause of [...WAITS_MS, 0]) {
      known = await issues()
      // Made only after the waits: one that was made a moment ago may not be listed yet, and would be there twice.
      const here = await find(known, where, pause ? [] : making)
      if (here) return { known, here }
      if (pause) await wait(pause)
    }
    const names = [...known.values()].filter(issue => isChannel(issue) && issue.open).map(issue => label(issue, known))
    throw new Error(`Nothing called ${where}; the channels are: ${names.join(', ') || 'none'}.`)
  }

  const topicOfRound: RoundTopicBlock = async ({ project, sessionId, name, named, remembered }) => {
    const { names } = await namesOf(slug(project))
    refuseWhatIsKeptOff(names)
    const known = await issues()
    const isOwn = (issue: Issue | undefined): issue is Issue => {
      if (!issue?.open || !isTopic(issue)) return false
      const seen = new Set<Issue>()
      let top = issue
      for (let up = top.parent === null ? undefined : known.get(top.parent); up && !seen.has(up); up = up.parent === null ? undefined : known.get(up.parent)) { seen.add(up); top = up }
      return isProject(top) && names.includes(slug(top.title))
    }
    const given = named.find(number => isOwn(known.get(number)))
    if (given !== undefined) return { number: given, isNamed: true }
    if (remembered !== null && isOwn(known.get(remembered))) return { number: remembered, isNamed: false }
    // By the marks and posts in the topics themselves: the one it is on; on several, or on none, the last one it said something in.
    const all = await Promise.all([...known.values()].filter(issue => isOwn(issue) && issue.posts > 0).map(async ({ number }) => {
      const said = await saidIn({ number })
      const last = said.filter(post => (post.work ? post.work.step !== 'past' && post.work.id === sessionId : name !== null && post.session === name)).pop()?.at ?? ''
      return { number, last, isOn: threadWorkSpellsBlock(said).some(spell => spell.until === null && spell.id === sessionId) }
    }))
    const on = all.filter(({ isOn }) => isOn)
    const [latest] = (on.length > 0 ? on : all.filter(({ last }) => last !== '')).sort((a, b) => b.last.localeCompare(a.last))
    return latest ? { number: latest.number, isNamed: false } : null
  }

  // ── writing ──

  /** Before anything is asked of GitHub: who is posting, and that the person has said what must stay off it. */
  function mayWrite(name: string | null, to?: string): void {
    if (!settings.keepOff || !settings.person) throw new Error('Sessions post nothing until the person has said, in Settings (Projects, Conversations on GitHub), what they are called and which projects never go on GitHub.')
    if (name !== null && !isThreadNameBlock(name)) throw new Error('A session name is one word: letters, digits, dots and hyphens.')
    if (name !== null && isPerson(name)) throw new Error(`${settings.person} posts their own words; use your session's name.`)
    if (to && !isThreadNameBlock(to)) throw new Error('--to takes one name.')
  }

  const nowMs = (): number => (deps.now ?? Date.now)()
  const isSaid = (said: Said[], as: string, body: string): boolean => {
    const last = said.filter(post => post.session === as).slice(-1)[0]
    return last !== undefined && last.body.trim() === body.trim() && Math.abs(nowMs() - Date.parse(last.at)) < SAME_POST_MS
  }
  /** Where a thread's newest posts begin. */
  const lastPage = (issue: Issue): number => Math.max(1, Math.ceil(issue.posts / PAGE_SIZE))

  /** A session's post, once. `before` is asked only when it is not there yet. */
  async function say(here: Issue, post: Parameters<typeof writeThreadPostBlock>[0], { said, before }: { said?: Said[]; before?: () => Promise<void> } = {}): Promise<void> {
    const body = writeThreadPostBlock(post)
    const wasSaid = isSaid(said ?? await saidIn(here, lastPage(here)), post.session, body)
    // A start or a stop is asked for only when the topic's marks have none that holds, so the same words before were an earlier one.
    if (wasSaid && (!post.work || post.work.step === 'result')) return
    await before?.()
    try {
      await github('POST', `${issuesAt}/${here.number}/comments`, { body })
    } catch (error) {
      // GitHub can have taken it and only its answer been lost.
      if (wasSaid || !isSaid(await saidIn(here, lastPage(here)).catch(() => []), post.session, body)) throw error
    }
  }
  const put = (topic: Issue, into: Issue): Promise<unknown> => github('POST', `${issuesAt}/${into.number}/sub_issues`, { sub_issue_id: topic.id, replace_parent: true })

  async function setLabel(issue: Pick<Issue, 'number' | 'labels'>, name: string, on: boolean): Promise<void> {
    if (on === issue.labels.includes(name)) return
    if (on) await github('POST', `${issuesAt}/${issue.number}/labels`, { labels: [name] })
    else await github('DELETE', `${issuesAt}/${issue.number}/labels/${encodeURIComponent(name)}`)
  }
  const setWaiting = (issue: Pick<Issue, 'number' | 'labels'>, on: boolean): Promise<void> => setLabel(issue, waiting, on)

  /** The name as the tab knows it, so "ada" also reaches Ada. */
  const addressed = (to: string | undefined): string | undefined => (isPerson(to) ? settings.person : to)

  function told(to: string | undefined, number: number): string | null {
    if (!to) return null
    if (isPerson(to)) return `It now waits for ${person}; go on with what does not need them.`
    if (listeners.isListening(to)) return `${to} is open and will be woken by this; no message needed.`
    return `Now tell them: SendMessage to ${to}: "[threads ${number}] you are named in this topic"`
  }

  const mustBeTopic = (issue: Issue, why: string): void => { if (!isTopic(issue)) throw new Error(why) }
  const mustBeOpen = (issue: Issue): void => { if (!issue.open) throw new Error(`${label(issue)} is settled; open a new topic instead.`) }

  function workMark(mark: ThreadWorkMarkBlock): ThreadWorkMarkBlock {
    if (!isThreadSessionIdBlock(mark.id)) throw new Error('This is for a Claude Code session: its id is not known here.')
    return mark
  }

  /** Take the label off when the person has answered since they were asked. */
  /** The person spoke: in the topic, or in a session's window, which that session wrote down. */
  const isTheirs = ({ session, work }: Pick<ThreadPostBlock, 'session' | 'work'>): boolean => session === null || (work?.step === 'fix' && isPerson(work.by))

  async function clearAnswered(here: Issue, said: Said[]): Promise<void> {
    const posts = [readThreadPostBlock(here.body), ...said].reverse()
    const answered = posts.findIndex(isTheirs)
    const asked = posts.findIndex(post => post.session !== null && isPerson(post.to))
    if (answered < 0 || (asked >= 0 && asked < answered)) return
    await setWaiting(here, false)
    here.labels = here.labels.filter(entry => entry !== waiting)
  }

  /** Before a session's post in a topic: whether the person has answered, and how much sessions have only talked since. Marks of the work, results too, are the record and no talk. */
  async function checkTurn(here: Issue, said: Said[]): Promise<void> {
    const posts = [readThreadPostBlock(here.body), ...said].reverse()
    const since = posts.findIndex(isTheirs)
    const row = (since < 0 ? posts : posts.slice(0, since)).filter(post => post.work === null).length
    if (row >= LIMIT) {
      await setWaiting(here, true)
      throw new Error(`Not posted: ${row} session posts in a row here. It now waits for ${person}; stop, and tell them so.`)
    }
    await clearAnswered(here, said)
  }

  // ── who is on a topic ──

  const isOnNow = (spell: ThreadWorkSpellBlock): boolean => spell.until === null
  const since = (at: string): string => `${at.slice(0, 16).replace('T', ' ')} UTC`
  const seenOpen = (name: string): string => (listeners.isListening(name) ? 'is open' : 'is not known to be open on this computer')

  /** The project's channel of this name that a topic of it can go to. */
  async function channelBeside(known: Known, here: Issue, from: string, to: string): Promise<Issue | null> {
    const up = here.parent === null ? undefined : known.get(here.parent)
    const home = up?.parent == null ? undefined : known.get(up.parent)
    if (!up || !home || !isChannel(up) || slug(up.title) !== from) return null
    return find(known, `${home.title}/${to}`, STARTERS)
  }

  /** What a mark cannot hold whole is said, not cut. */
  function mustBeAPage(text: string): void {
    if (text.trim().length > STATE_AT_MOST) throw new Error(`Where it stands is a page: at most ${STATE_AT_MOST.toLocaleString('en-US')} characters, and this has ${text.trim().length.toLocaleString('en-US')}. Leave out how it got there.`)
    const problem = threadStatePageProblemBlock(text)
    if (problem) throw new Error(`Not written. ${problem}`)
  }

  /** What is left of what a topic was given: the facts, and nothing on what to do with them. */
  /** Who worked, since then, on a topic or on anything inside the place. */
  async function workersUnder(known: Map<number, Issue>, place: Issue, since: string): Promise<Set<string>> {
    const ids = new Set<string>()
    for (const issue of known.values()) {
      let up: Issue | undefined = issue
      for (let depth = 0; up && up !== place && depth < 10; depth += 1) up = up.parent === null ? undefined : known.get(up.parent)
      if (up !== place || !isTopic(issue) || issue.posts === 0) continue
      // Settled before it was given: nobody was on it since.
      if (issue.closedAt && issue.closedAt < since) continue
      for (const id of threadWorkersSinceBlock(await saidIn(issue), since)) ids.add(id)
    }
    return ids
  }

  async function leftOf(known: Map<number, Issue>, here: Issue): Promise<string> {
    const said = await saidIn(here)
    const given = threadGivenBlock(said)
    if (!given) return `Nothing is given for ${label(here)}: no share of the week, and no time.`
    const now = nowMs()
    const lines: string[] = []
    if (given.share !== null) {
      const used = weekShareUsedBlock(await deps.usageLog(), { since: given.at, sessionIds: [...await workersUnder(known, here, given.at)], now })
      lines.push(used.isOver ? `The ${given.share}% was for a week that has ended.`
        : !used.isMeasured ? `${given.share}% of the week is given; nothing is measured since.`
          : `${used.percent.toFixed(1)}% of the week used, of ${given.share}%${used.percent >= given.share ? ': used up' : ''}.`)
    }
    if (given.until !== null) {
      const left = Date.parse(given.until) - now
      lines.push(left > 0 ? `${durationWords(left)} left.` : `The time ended ${durationWords(-left)} ago.`)
    }
    return lines.join(' ')
  }

  function mustFit(fields: Record<string, string | undefined>): void {
    for (const [flag, value] of Object.entries(fields)) {
      if (value && value.length > THREAD_MARK_WORDS_BLOCK) throw new Error(`--${flag} takes ${THREAD_MARK_WORDS_BLOCK} characters at most, and this has ${value.length}. Say it shorter there, and the rest in the words of the post.`)
    }
  }

  // ── its line in So Far ──

  /** Before anything is posted: a line that is not there is said first. */
  async function checkLine(line: string | undefined): Promise<void> {
    if (!line) return
    if (!deps.file || !deps.mustBeLine) throw new Error('--line needs the vault, which is not known here.')
    await deps.mustBeLine(line)
  }
  const timesOn = (said: Said[]) => threadWorkSpellsBlock(said).map(({ id, from, until }) => ({ id, since: from, until: until ?? new Date(nowMs()).toISOString() }))
  /** Under the line named, before anyone worked on it. */
  async function putUnder(line: string | undefined, { number, title }: Pick<Issue, 'number' | 'title'>): Promise<string | null> {
    const filed = line && deps.file ? await deps.file({ line, topic: { number, title }, sessions: [] }) : null
    return filed && `It is under "${filed.title}" in So Far.`
  }

  /** A brief's words, or why they cannot be used. They have to fit in a post, where they go when GitHub does not let them be attached. */
  async function briefWords(path: string, post: Parameters<typeof writeThreadPostBlock>[0]): Promise<string> {
    const words = await deps.readFile?.(path).catch(() => null)
    if (!words?.trim()) throw new Error(`Nothing was posted: ${path} cannot be read, or is empty. --brief takes a file; its words go into the topic.`)
    const length = writeThreadPostBlock({ ...post, brief: words.trim() }).length
    if (length > THREAD_POST_LIMIT_BLOCK) throw new Error(`Nothing was posted: GitHub takes ${THREAD_POST_LIMIT_BLOCK.toLocaleString('en-US')} characters in a post, and with this brief it has ${length.toLocaleString('en-US')}. Make it shorter.`)
    return words.trim()
  }
  /** What a post says of its brief: where it is attached, or the words themselves. */
  const inPost = (answer: BriefAnswerBlock, words: string) => ('refused' in answer ? words : answer)
  const whyInPost = (answer: BriefAnswerBlock | null): string | null =>
    answer && 'refused' in answer ? `The brief's words are in the post itself, because GitHub did not let the sessions' bot attach them to the topic. ${answer.refused}` : null

  /** Attach a brief to a topic that was just opened, or opened by the same command before, and have its opening post say so. */
  async function briefOfOpening({ number, body }: Pick<Issue, 'number' | 'body'>, post: Parameters<typeof writeThreadPostBlock>[0], words: string): Promise<BriefAnswerBlock | null> {
    const own = readThreadPostBlock(body)
    if (own.brief === plainThreadWordsBlock(words)) return null
    try {
      const answer = await briefs.attach(number, words, own.briefArtifact ? [own.briefArtifact] : [])
      if ('refused' in answer || answer.number !== own.briefArtifact) await github('PATCH', `${issuesAt}/${number}`, { body: writeThreadPostBlock({ ...post, brief: inPost(answer, words) }) })
      return answer
    } catch (error) {
      throw new Error(`Topic ${number} is opened, but its brief is not there yet. Give the same command again: it goes on from there. ${(error as Error).message}`)
    }
  }

  return {
    'threads.open': async ({ where }) => {
      const { known, tops } = where
        ? await look(where).then(({ known: all, here }) => ({ known: all, tops: [here] }))
        : await issues().then(all => ({ known: all, tops: [...all.values()].filter(issue => issue.open && !(issue.parent !== null && all.get(issue.parent)?.open)).sort((a, b) => a.number - b.number) }))
      const lines: string[] = []
      const show = (issue: Issue, depth: number): void => {
        lines.push(`${'  '.repeat(depth)}${label(issue)} (${issue.posts} posts)${[waiting, PAUSED].map(name => (issue.labels.includes(name) ? ` [${name}]` : '')).join('')}${issue.open ? '' : ' [settled]'}`)
        for (const child of inside(known, issue.number)) if (child.open) show(child, depth + 1)
      }
      for (const top of tops) show(top, 0)
      return says(...(lines.length ? lines : ['Nothing is open.']))
    },

    'threads.read': async ({ where, all }) => {
      const { known, here } = await look(where)
      const lines: string[] = []
      const path: Issue[] = []
      for (let up = here.parent; up !== null;) {
        const above = known.get(up)
        if (!above || path.includes(above)) break
        path.unshift(above)
        up = above.parent
      }
      for (const step of path) {
        // The channel's own line says which project it is in.
        if (isProject(step)) continue
        lines.push(label(step, known))
        if (isTopic(step)) lines.push(shown(step.body, step.number), '')
      }
      lines.push(`${label(here, known)}${here.open ? '' : ' [settled]'}`)
      if (isTopic(here)) lines.push(shown(here.body, here.number))
      const said = await saidIn(here)
      const state = isTopic(here) && !all ? threadStateBlock(said) : null
      const some = state ? said.slice(said.indexOf(state)) : isTopic(here) ? said : said.slice(-15)
      if (some.length < said.length) lines.push(state ? `(${said.length - some.length} older posts are left out: --all has them. Where it stands:)` : `(the last 15 of ${said.length} posts)`)
      for (const post of some) lines.push('', `--- ${post.at.slice(0, 16).replace('T', ' ')} UTC`, shown(post.body, here.number))
      const rounds = isTopic(here) ? await deps.rounds?.(here.number).catch(() => []) ?? [] : []
      if (rounds.length) lines.push('', `Shown to ${person} in a session's window, kept on this computer and not on GitHub (${rounds[0].folder}):`)
      for (const round of rounds) {
        lines.push('', `--- ${round.at.slice(0, 16).replace('T', ' ')} UTC, ${round.by} showed ${round.files.map(file => file.name).join(', ')}`, round.says)
        if (round.answer) lines.push('', `${person} answered in the window: ${round.answer.text}`)
      }
      const topics = inside(known, here.number)
      if (topics.length) lines.push('', 'Topics inside:', ...topics.map(topic => `  ${label(topic)}${topic.open ? '' : ' [settled]'}`))
      const on = here.open ? threadWorkSpellsBlock(said).filter(isOnNow) : []
      if (on.length) lines.push('', ...on.map(spell => `On it now: ${spell.session}, since ${since(spell.from)}; it ${seenOpen(spell.session)}.`))
      return says(...lines)
    },

    'threads.round': async ({ text }) => {
      const settledAt = async () => new Map([...(await issues()).values()].flatMap(({ number, open, closedAt }) => (!open && closedAt ? [[number, closedAt] as const] : [])))
      return says(await deps.keepRounds?.(text, topicOfRound, settledAt) ?? null)
    },

    'threads.brief': async ({ where }) => {
      const { here } = await look(where)
      mustBeTopic(here, 'Only a topic has a brief.')
      const latest = [readThreadPostBlock(here.body), ...await saidIn(here)].reverse().find(post => post.brief || post.briefArtifact)
      return says(latest?.briefArtifact ? await briefs.read(here.number, latest.briefArtifact) : latest?.brief ?? `There is no brief in ${label(here)}.`)
    },

    'threads.post': async ({ as, where, text, to }) => {
      mayWrite(as, to)
      const { here } = await look(where, STARTERS)
      if (to && !isTopic(here)) throw new Error('To name someone, open a topic; a channel post is for whoever reads it.')
      if (isProject(here)) throw new Error('Post in one of the project\'s channels, not in the project itself.')
      mustBeOpen(here)
      const said = isTopic(here) ? await saidIn(here) : undefined
      await say(here, { session: as, to: addressed(to), text }, { said, before: async () => { if (said) await checkTurn(here, said) } })
      if (isPerson(to)) await setWaiting(here, true)
      listeners.register(as)
      return says(`Posted in ${label(here)}.`, told(to, here.number))
    },

    'threads.topic': async ({ as, where, title, text, to, line, brief }) => {
      mayWrite(as, to)
      const { known, here } = await look(where, STARTERS)
      if (isProject(here)) throw new Error('Open a topic in one of the project\'s channels, not in the project itself.')
      mustBeOpen(here)
      await checkLine(line)
      const post = { session: as, to: addressed(to), text }
      const words = brief ? await briefWords(brief, post) : undefined
      // The label goes with it: put on afterwards it could fail, and the topic be opened a second time.
      const opening = { title: title.replace(/\s+/g, ' ').trim(), labels: isPerson(to) ? [waiting] : [], body: writeThreadPostBlock(post) }
      // There already when GitHub's answer was lost, or its brief did not get there: here, or not yet put in its place. Its brief is not part of what it is known by.
      const said = readThreadPostBlock(opening.body)
      const isSame = ({ body }: Issue): boolean => { const own = readThreadPostBlock(body); return own.session === said.session && own.to === said.to && own.text === said.text }
      const same = [...known.values()].find(issue => issue.open && isTopic(issue) && issue.title === opening.title && isSame(issue) && (issue.parent === null || issue.parent === here.number))
      if (same && same.parent === null) await put(same, here)
      const { number } = same ?? await openIssue(opening, here.number)
      listeners.register(as)
      // Only an issue that is there can have something attached.
      const attached = words === undefined ? null : await briefOfOpening({ number, body: same?.body ?? opening.body }, post, words)
      return says(`Topic ${number} opened in ${label(here)}: https://github.com/${repo.owner}/${repo.name}/issues/${number}`, whyInPost(attached), await putUnder(line, { number, title: opening.title }), told(to, number))
    },

    'threads.move': async ({ as, where, into }) => {
      mayWrite(as)
      const { known, here } = await look(where)
      mustBeTopic(here, 'Only a topic can be moved.')
      const there = await find(known, into, STARTERS)
      if (!there) throw new Error(`Nothing called ${into}.`)
      if (isProject(there)) throw new Error('Move it into one of the project\'s channels.')
      mustBeOpen(there)
      const path = new Set<number>()
      for (let up: Issue | undefined = there; up && !path.has(up.number); up = up.parent === null ? undefined : known.get(up.parent)) path.add(up.number)
      if (path.has(here.number)) throw new Error('A topic cannot go inside itself.')
      await put(here, there)
      listeners.register(as)
      return says(`${label(here)} is now in ${label(there, known)}.`)
    },

    'threads.settle': async ({ as, where, text }) => {
      mayWrite(as)
      const { known, here } = await look(where)
      mustBeTopic(here, 'Only a topic is settled.')
      mustBeOpen(here)
      const left = inside(known, here.number).filter(topic => topic.open)
      if (left.length) throw new Error(`Still open inside it: ${left.map(topic => label(topic)).join('; ')}.`)
      await say(here, { session: as, text: `Settled: ${text}` })
      const above = here.parent === null ? undefined : known.get(here.parent)
      if (above) await say(above, { session: as, text: `#${here.number} ${here.title}, settled: ${text}` })
      await setWaiting(here, false)
      // Closed last: once it is, this cannot be done again.
      await github('PATCH', `${issuesAt}/${here.number}`, { state: 'closed' })
      listeners.register(as)
      return says(`Settled ${label(here)}; the answer is posted one level up.`)
    },

    'threads.channel': async ({ where }) => {
      mayWrite(null)
      const channel = slug(where.replace(/^#/, '')).split('/').slice(1).join('/')
      if (!channel || channel.includes('/')) throw new Error('A channel belongs to a project: thinkspc threads channel <project>/<channel>.')
      const { known, here } = await look(where, [channel])
      return says(`${label(here, known)} is there.`)
    },

    'threads.work': async ({ as, where, brief, insteadOf, line }) => {
      mayWrite(as)
      mustFit({ brief })
      const { id } = workMark({ step: 'start', id: deps.sessionId ?? '', brief: null })
      const { known, here } = await look(where)
      mustBeTopic(here, 'Only a topic is worked on; open one for this first.')
      mustBeOpen(here)
      const said = await saidIn(here)
      const on = threadWorkSpellsBlock(said).filter(isOnNow)
      const isMine = (spell: ThreadWorkSpellBlock): boolean => spell.id === id || spell.session === as
      const others = on.filter(spell => !isMine(spell))
      const other = others.find(spell => spell.session !== insteadOf)
      if (other && others.length > 1) throw new Error(`Not started: ${others.map(spell => spell.session).join(' and ')} are on ${label(here)}. Leave it to them; for each that is gone: thinkspc threads stop ${here.number} --as ${as} --instead-of <its name>.`)
      if (other) throw new Error(`Not started: ${other.session} has been on ${label(here)} since ${since(other.from)}, and ${seenOpen(other.session)}. Leave it to them; if they handed it to you or are gone, take it over with --instead-of ${other.session}.`)
      const general = await channelBeside(known, here, 'ideas', 'general')
      const before = others.find(spell => spell.session === insteadOf)
      const start = { session: as, text: 'Started on this.', work: { step: 'start' as const, id, brief: brief ?? null, ...(before ? { after: before.id } : {}), ...(general ? { wasIdea: true as const } : {}) } }
      const words = brief ? await briefWords(brief, start) : undefined
      await checkLine(line)
      // In the topic once, whoever goes on from it; one given late is added, and one that changed is a new version of the one there.
      const posts = [readThreadPostBlock(here.body), ...said].reverse()
      const latest = posts.find(post => post.brief || post.briefArtifact)
      const isInPost = words !== undefined && latest?.brief === plainThreadWordsBlock(words)
      const attached = words === undefined || isInPost ? null : await briefs.attach(here.number, words, posts.flatMap(post => post.briefArtifact ?? []))
      const isNewBrief = attached !== null && ('refused' in attached || attached.isChanged || latest?.briefArtifact !== attached.number)
      if (before || isNewBrief || !on.some(spell => spell.id === id)) {
        await say(here, attached && isNewBrief ? { ...start, brief: inPost(attached, words!) } : start, { said })
        // Two can look at the same moment and both see nobody. Whoever GitHub has first keeps it.
        const first = threadWorkSpellsBlock(await saidIn(here)).filter(isOnNow)[0]
        if (first && !isMine(first)) {
          await say(here, { session: as, text: 'Stopped.', work: { step: 'stop', id } })
          throw new Error(`Not started: ${first.session} started on ${label(here)} a moment before you. Leave it to them.`)
        }
      }
      await clearAnswered(here, said)
      await setLabel(here, PAUSED, false)
      if (general) await put(here, general)
      listeners.register(as)
      return says(`${label(here)}: its record says you are on it.`, whyInPost(attached), await putUnder(line, here))
    },

    'threads.stop': async ({ as, where, insteadOf }) => {
      mayWrite(as)
      const { id } = workMark({ step: 'stop', id: deps.sessionId ?? '' })
      const { known, here } = await look(where)
      mustBeTopic(here, 'Only a topic is worked on.')
      if (!here.open) return says(`${label(here)} is settled, so nobody is on it any more.`)
      const said = await saidIn(here)
      const on = threadWorkSpellsBlock(said).filter(isOnNow)
      // By its name too: a session that was opened anew has another id than the one that started.
      const mine = insteadOf ? on.find(spell => spell.session === insteadOf) : on.find(spell => spell.id === id) ?? on.find(spell => spell.session === as)
      // One the person answered is on it too, though it never said that it started.
      const answered = insteadOf || mine ? null : threadAnsweredBlock([readThreadPostBlock(here.body), ...said])
      const isAnswered = answered?.session === as && answered.isOn
      if (mine || isAnswered) await say(here, { session: as, text: insteadOf ? `${insteadOf} is no longer on this.` : 'Stopped.', work: { step: 'stop', id: mine?.id ?? id } }, { said })
      // An idea nobody finished is an idea again, or it would never be taken up.
      const sinceResult = said.slice(said.map(post => post.work?.step).lastIndexOf('result') + 1)
      const isIdea = on.every(spell => spell === mine) && sinceResult.some(({ work }) => work?.step === 'start' && work.wasIdea)
      const ideas = isIdea ? await channelBeside(known, here, 'general', 'ideas') : null
      if (ideas) await put(here, ideas)
      listeners.register(as)
      return says(mine || isAnswered ? `${label(here)}: its record says ${insteadOf ?? 'you'} stopped.` : `${label(here)}: its record has ${insteadOf ? `no ${insteadOf}` : 'you not'} on it, so there was nothing to stop.`, ideas ? 'It is back in ideas.' : null)
    },

    'threads.state': async ({ as, where, text }) => {
      mayWrite(as)
      const work = workMark({ step: 'state', id: deps.sessionId ?? '' })
      mustBeAPage(text)
      const { here } = await look(where)
      mustBeTopic(here, 'Only the work on a topic stands somewhere.')
      mustBeOpen(here)
      const said = await saidIn(here)
      if (threadStateBlock(said)?.text !== text.trim()) await say(here, { session: as, text, work }, { said })
      listeners.register(as)
      return says(`${label(here)}: whoever goes on starts from this.`)
    },

    'threads.fix': async ({ as, where, text, by }) => {
      mayWrite(as)
      const asked = addressed(by) ?? as
      if (!isThreadNameBlock(asked)) throw new Error('--by takes one name: the person, or a session.')
      const work = workMark({ step: 'fix', id: deps.sessionId ?? '', by: asked })
      const { here } = await look(where)
      mustBeTopic(here, 'Only work on a topic is sent back.')
      mustBeOpen(here)
      const said = await saidIn(here)
      const last = said[said.length - 1]
      if (!(last?.work?.step === 'fix' && last.work.by === asked && last.text === text.trim())) await say(here, { session: as, text, work }, { said })
      await setWaiting(here, false)
      listeners.register(as)
      return says(`${label(here)}: written down as asked by ${asked}. Whoever takes it on: thinkspc threads work ${here.number}, and a result when it is done.`)
    },

    'threads.remind': async ({ as, where, on }) => {
      mayWrite(as)
      const day = on === 'none' ? null : on
      if (day !== null && !isThreadDayBlock(day)) throw new Error('--on takes a day, 2027-01-04, or none.')
      const work = workMark({ step: 'remind', id: deps.sessionId ?? '', on: day })
      const { here } = await look(where)
      mustBeTopic(here, 'Only a topic comes back on a day.')
      mustBeOpen(here)
      await say(here, { session: as, text: day ? `Comes back on ${day}.` : 'Does not come back by itself any more.', work }, { said: await saidIn(here) })
      listeners.register(as)
      return says(day ? `${label(here)} waits for ${person} from ${day}, in the Build tab.` : `${label(here)} no longer comes back on a day.`)
    },

    'threads.pause': async ({ as, where, text }) => {
      mayWrite(as)
      const work = workMark({ step: 'pause', id: deps.sessionId ?? '' })
      mustBeAPage(text)
      const { here } = await look(where)
      mustBeTopic(here, 'Only a topic is paused.')
      mustBeOpen(here)
      await say(here, { session: as, text, work }, { said: await saidIn(here) })
      await setLabel(here, PAUSED, true)
      listeners.register(as)
      return says(`${label(here)} is paused. Whoever takes it up again: thinkspc threads work ${here.number}.`)
    },

    'threads.give': async ({ as, where, share, for: time }) => {
      mayWrite(as)
      const part = share === undefined ? null : Number(share.replace(/%$/, ''))
      if (part !== null && !isThreadShareBlock(part)) throw new Error('--share takes a percent of the week: 3.')
      const ms = time === undefined ? null : msIn(time)
      if (time !== undefined && ms === null) throw new Error('--for takes a time of at most a week: 1h, 45m or 1h30m.')
      if (part === null && ms === null) throw new Error(`Say what ${person} gave: --share 3, --for 1h, or both.`)
      const until = ms === null ? null : new Date(nowMs() + ms).toISOString()
      const work = workMark({ step: 'give', id: deps.sessionId ?? '', share: part, until })
      const { here } = await look(where)
      mustBeTopic(here, `Only a topic is given something here; ${person} gives a project its share in the Build tab.`)
      mustBeOpen(here)
      const words = [part !== null && `${part}% of the week`, ms !== null && durationWords(ms)].filter(Boolean).join(' and ')
      await say(here, { session: as, text: `${person} gave this ${words}.`, work }, { said: await saidIn(here) })
      listeners.register(as)
      return says(`${label(here)} has ${words}. How much is left: thinkspc threads share ${here.number}`)
    },

    'threads.past': async ({ as, where, text, session, from, until }) => {
      mayWrite(as)
      if (!isThreadSittingIdBlock(session)) throw new Error('--session takes the session\'s own id, as in its record.')
      const [began, ended] = [from, until].map(at => Date.parse(at ?? ''))
      if (!(began <= ended && ended <= nowMs())) throw new Error('--from and --until take when it began and ended, the first before the second and both in the past.')
      const { here } = await look(where)
      mustBeTopic(here, 'Only a topic was worked on.')
      const work = { step: 'past', id: session, from: new Date(began).toISOString(), until: new Date(ended).toISOString() } as const
      const said = await saidIn(here)
      if (!said.some(post => post.work?.step === 'past' && post.work.id === work.id && post.work.from === work.from)) await say(here, { session: as, text, work }, { said })
      return says(`${label(here)}: its record has that session.`)
    },

    'threads.line': async ({ as, where, line }) => {
      mayWrite(as)
      const { here } = await look(where)
      mustBeTopic(here, 'Only a topic is put under a line.')
      await checkLine(line)
      const filed = await deps.file?.({ line, topic: { number: here.number, title: here.title }, sessions: timesOn(await saidIn(here)) })
      return says(`${label(here)} is under "${filed?.title}" in So Far.`)
    },

    'threads.join': async ({ as }) => {
      mayWrite(as)
      if (!isThreadSessionIdBlock(deps.sessionId)) throw new Error('This is for a Claude Code session: its id is not known here.')
      listeners.register(as)
      return says(`This session answers to ${as} in Threads from now on.`)
    },

    'threads.share': async ({ where }) => {
      const { known, here } = await look(where)
      if (isTopic(here)) return says(await leftOf(known, here))
      const project = isProject(here) ? here : known.get(here.parent ?? 0)
      const general = project && isProject(project) ? namedIssue(known, isChannel, ['general'], project.number) : undefined
      if (!project || !general) throw new Error('Name a project: thinkspc threads share <project>.')
      const given = weekShareInBlock(await saidIn(general))
      if (!given) return says(`No share of the week is given for ${project.title}. Do not work through its ideas; ${person} gives one in the Build tab, or by posting in its general: @<coordinator> Work through #ideas with 10% of this week.`)
      const now = nowMs()
      // Everyone who worked on the project's topics since, and whoever coordinates it.
      const ids = new Set([...listeners.idsOf(given.to), ...await workersUnder(known, project, given.at)])
      const used = weekShareUsedBlock(await deps.usageLog(), { since: given.at, sessionIds: [...ids], now })
      if (used.isOver) return says(`The ${given.share}% for ${project.title} was for a week that has ended. Start nothing new; ask ${person} for a share of this one.`)
      const said = `${used.percent.toFixed(1)}% of the week used, of the ${given.share}% ${person} gave ${project.title} on ${given.at.slice(0, 16).replace('T', ' ')} UTC.`
      if (!used.isMeasured) {
        return says(said, now - Date.parse(given.at) < FIRST_READING_MS
          ? 'It was given just now, so nothing is measured yet. There is room for the first idea.'
          : `But this computer has measured nothing since, so that is not known. Start nothing new, and tell ${person}.`)
      }
      return says(said, used.percent >= given.share ? 'It is used up: finish what is under way, start nothing new, and say so.' : 'There is room for the next idea.')
    },

    'threads.result': async ({ as, where, text, checks, review, link, file, line }) => {
      mayWrite(as)
      if (file && !isThreadVaultFileBlock(file)) throw new Error('--file takes a path inside the vault, such as notes/sidebar.md.')
      if (file && !await deps.hasFile?.(file)) throw new Error(`The vault has no ${file}.`)
      const mark = workMark({ step: 'result', id: deps.sessionId ?? '', checks: checks ?? null, review: review ?? null, link: link ?? null, ...(file ? { file } : {}) })
      if (link && !isThreadResultLinkBlock(link)) throw new Error('--link takes the address of a pull request or a commit on GitHub.')
      mustFit({ checks, review })
      const { here } = await look(where)
      mustBeTopic(here, 'Only a topic has a result.')
      if (!here.open) throw new Error(`Not posted: ${label(here)} was settled meanwhile, so no result is waited for. Stop, and tell whoever gave you the work what is left lying about, such as a branch.`)
      const said = await saidIn(here)
      if (line && !deps.file) throw new Error('--line needs the vault, which is not known here.')
      // Filed first: a line that is not there is said before anything is posted.
      const filed = deps.file ? await deps.file({ ...(line ? { line } : {}), topic: { number: here.number, title: here.title }, sessions: timesOn(said) }) : null
      await say(here, { session: as, to: settings.person, text, work: mark }, { said })
      await setWaiting(here, true)
      listeners.register(as)
      return says(
        `${label(here)}: the result is there, and it waits for ${person}.`,
        filed ? `It is under "${filed.title}" in So Far.` : 'It is under no line in So Far; --line puts it there.',
      )
    },
  }
}
