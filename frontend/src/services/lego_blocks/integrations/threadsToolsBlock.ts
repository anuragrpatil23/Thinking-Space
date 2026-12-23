// `thinkspc threads ...`: how an AI session reads and posts in the person's
// threads repository. A project holds channels, a channel holds quick posts and
// topics, a topic can hold topics; each is an issue nested in the one above. A
// channel carries on; a topic ends when it is settled.
//
// Two rules live here because a session cannot be trusted to keep them itself:
// what the person said never goes on GitHub is refused, and so is a seventh
// session post in a row, so that sessions do not talk on without the person.

import {
  THREAD_CHANNEL_LABEL_BLOCK, THREAD_PROJECT_LABEL_BLOCK, isQuietThreadPostBlock, isThreadNameBlock, isThreadResultLinkBlock, isThreadSessionIdBlock,
  readThreadPostBlock, threadWaitingLabelBlock, weekShareInBlock, writeThreadPostBlock, type ThreadWorkMarkBlock,
} from '../units/threadPostBlock'
import type { ThreadsToolResult, ThreadsToolsBlock } from '../units/threadsCapabilityBlock'
import type { ThreadsSettingsBlock } from '../units/threadsSettingsBlock'
import { weekShareUsedBlock } from '../units/weekShareUsedBlock'

/** Session posts in a row, with nothing from the person, before a topic waits for them. */
const LIMIT = 6
const STARTERS = ['general', 'ideas']
/** GitHub can take a few seconds to list an issue it has just made. */
const WAITS_MS = [2000, 3000]
const PAGES = 40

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
  /** Put a topic, and the time each session was on it, under a line of So Far. */
  file?: (work: { line: string; topic: { number: number; title: string }; sessions: Array<{ id: string; since: string; until: string }> }) => Promise<{ title: string }>
  now?: () => number
  wait?: (ms: number) => Promise<void>
}

interface Issue { id: number; number: number; title: string; body: string; open: boolean; posts: number; labels: string[]; parent: number | null }
type Known = Map<number, Issue>
interface Said { body: string; at: string }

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
          nodes { number title body state databaseId parent { number } comments { totalCount } labels(first: 10) { nodes { name } } } } } }`,
        variables: { after },
      }) as { data?: { repository?: null | { isPrivate: boolean; issues: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: Array<{ number: number; title: string; body: string; state: string; databaseId: number; parent: { number: number } | null; comments: { totalCount: number }; labels: { nodes: Array<{ name: string }> } }> } } } }
      const found = answer.data?.repository
      if (!found) throw new Error(`The sessions' bot cannot see ${settings.repo}.`)
      if (found.isPrivate !== true) throw new Error(`${settings.repo} is public, so nothing is read or posted there. Make it private first.`)
      for (const node of found.issues.nodes) {
        known.set(node.number, {
          id: node.databaseId, number: node.number, title: node.title, body: node.body, open: node.state === 'OPEN', posts: node.comments.totalCount,
          labels: node.labels.nodes.map(entry => entry.name), parent: node.parent?.number ?? null,
        })
      }
      if (!found.issues.pageInfo.hasNextPage) return known
      after = found.issues.pageInfo.endCursor
    }
    throw new Error('There are more threads than this can read.')
  }

  async function saidIn(number: number): Promise<Said[]> {
    const said: Said[] = []
    for (let page = 1; page <= PAGES; page += 1) {
      const some = await github('GET', `${issuesAt}/${number}/comments?per_page=100&page=${page}`) as Array<{ body: string; created_at: string }>
      said.push(...some.map(comment => ({ body: comment.body, at: comment.created_at })))
      if (some.length < 100) break
    }
    return said
  }

  /** From when to when each session was on a topic, by the marks they left in it. */
  function spellsIn(said: Said[]): Array<{ id: string; since: string; until: string }> {
    const now = new Date((deps.now ?? Date.now)()).toISOString()
    const spells: Array<{ id: string; since: string; until: string }> = []
    const isOn = new Map<string, { id: string; since: string; until: string }>()
    for (const { body, at } of said) {
      const { work, session } = readThreadPostBlock(body)
      if (!work || !session) continue
      if (work.step === 'start') {
        if (isOn.has(work.id)) continue
        const spell = { id: work.id, since: at, until: now }
        spells.push(spell)
        isOn.set(work.id, spell)
      } else {
        // A result ends everybody's time on it.
        for (const id of work.step === 'stop' ? [work.id] : [...isOn.keys()]) { const spell = isOn.get(id); if (spell) spell.until = at; isOn.delete(id) }
      }
    }
    return spells
  }

  /** A post as it is read here: who, to whom, and the words, without the marks. */
  function shown(body: string): string {
    const post = readThreadPostBlock(body)
    return `**${post.session ?? person}**${post.to ? ` to: ${post.to}` : ''}\n\n${post.text}`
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
    const made = await github('POST', issuesAt, { title, labels: [kind], body }) as { id: number; number: number }
    if (parent !== null) await github('POST', `${issuesAt}/${parent}/sub_issues`, { sub_issue_id: made.id })
    return { id: made.id, number: made.number, title, body, open: true, posts: 0, labels: [kind], parent }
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
    const loose = namedIssue(known, isChannel, [project], null)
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
      const here = await find(known, where, making)
      if (here) return { known, here }
      if (pause) await wait(pause)
    }
    const names = [...known.values()].filter(issue => isChannel(issue) && issue.open).map(issue => label(issue, known))
    throw new Error(`Nothing called ${where}; the channels are: ${names.join(', ') || 'none'}.`)
  }

  // ── writing ──

  /** Before anything is asked of GitHub: who is posting, and that the person has said what must stay off it. */
  function mayWrite(name: string | null, to?: string): void {
    if (!settings.keepOff || !settings.person) throw new Error('Sessions post nothing until the person has said, in Settings (Projects, Conversations on GitHub), what they are called and which projects never go on GitHub.')
    if (name !== null && !isThreadNameBlock(name)) throw new Error('A session name is one word: letters, digits, dots and hyphens.')
    if (name !== null && isPerson(name)) throw new Error(`${settings.person} posts their own words; use your session's name.`)
    if (to && !isThreadNameBlock(to)) throw new Error('--to takes one name.')
  }

  const comment = (number: number, body: string): Promise<unknown> => github('POST', `${issuesAt}/${number}/comments`, { body })
  const put = (topic: Issue, into: Issue): Promise<unknown> => github('POST', `${issuesAt}/${into.number}/sub_issues`, { sub_issue_id: topic.id, replace_parent: true })

  async function setWaiting(issue: Pick<Issue, 'number' | 'labels'>, on: boolean): Promise<void> {
    if (on === issue.labels.includes(waiting)) return
    if (on) await github('POST', `${issuesAt}/${issue.number}/labels`, { labels: [waiting] })
    else await github('DELETE', `${issuesAt}/${issue.number}/labels/${encodeURIComponent(waiting)}`)
  }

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

  /** Before a session's post in a topic: whether the person has answered, and how many sessions have spoken since. */
  async function checkTurn(here: Issue): Promise<void> {
    const said = [here.body, ...(await saidIn(here.number)).map(post => post.body)].map(readThreadPostBlock).reverse()
    const since = said.findIndex(post => post.session === null)
    const row = (since < 0 ? said : said.slice(0, since)).filter(post => !isQuietThreadPostBlock(post)).length
    if (row >= LIMIT) {
      await setWaiting(here, true)
      throw new Error(`Not posted: ${row} session posts in a row here. It now waits for ${person}; stop, and tell them so.`)
    }
    const asked = said.findIndex(post => post.session !== null && isPerson(post.to))
    if (since >= 0 && (asked < 0 || since < asked)) {
      await setWaiting(here, false)
      here.labels = here.labels.filter(entry => entry !== waiting)
    }
  }

  return {
    'threads.open': async ({ where }) => {
      const { known, tops } = where
        ? await look(where).then(({ known: all, here }) => ({ known: all, tops: [here] }))
        : await issues().then(all => ({ known: all, tops: [...all.values()].filter(issue => issue.open && !(issue.parent !== null && all.get(issue.parent)?.open)).sort((a, b) => a.number - b.number) }))
      const lines: string[] = []
      const show = (issue: Issue, depth: number): void => {
        lines.push(`${'  '.repeat(depth)}${label(issue)} (${issue.posts} posts)${issue.labels.includes(waiting) ? ` [${waiting}]` : ''}${issue.open ? '' : ' [settled]'}`)
        for (const child of inside(known, issue.number)) if (child.open) show(child, depth + 1)
      }
      for (const top of tops) show(top, 0)
      return says(...(lines.length ? lines : ['Nothing is open.']))
    },

    'threads.read': async ({ where }) => {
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
        if (isTopic(step)) lines.push(shown(step.body), '')
      }
      lines.push(`${label(here, known)}${here.open ? '' : ' [settled]'}`)
      if (isTopic(here)) lines.push(shown(here.body))
      const said = await saidIn(here.number)
      const some = isTopic(here) ? said : said.slice(-15)
      if (some.length < said.length) lines.push(`(the last 15 of ${said.length} posts)`)
      for (const post of some) lines.push('', `--- ${post.at.slice(0, 16).replace('T', ' ')} UTC`, shown(post.body))
      const topics = inside(known, here.number)
      if (topics.length) lines.push('', 'Topics inside:', ...topics.map(topic => `  ${label(topic)}${topic.open ? '' : ' [settled]'}`))
      return says(...lines)
    },

    'threads.post': async ({ as, where, text, to }) => {
      mayWrite(as, to)
      const { here } = await look(where, STARTERS)
      if (to && !isTopic(here)) throw new Error('To name someone, open a topic; a channel post is for whoever reads it.')
      if (isProject(here)) throw new Error('Post in one of the project\'s channels, not in the project itself.')
      mustBeOpen(here)
      if (isTopic(here)) await checkTurn(here)
      await comment(here.number, writeThreadPostBlock({ session: as, to: addressed(to), text }))
      if (isPerson(to)) await setWaiting(here, true)
      listeners.register(as)
      return says(`Posted in ${label(here)}.`, told(to, here.number))
    },

    'threads.topic': async ({ as, where, title, text, to }) => {
      mayWrite(as, to)
      const { here } = await look(where, STARTERS)
      if (isProject(here)) throw new Error('Open a topic in one of the project\'s channels, not in the project itself.')
      mustBeOpen(here)
      const made = await github('POST', issuesAt, { title, body: writeThreadPostBlock({ session: as, to: addressed(to), text }) }) as { id: number; number: number; html_url: string }
      try {
        await github('POST', `${issuesAt}/${here.number}/sub_issues`, { sub_issue_id: made.id })
      } catch (error) {
        // Outside any channel nobody would ever see it, and trying again would make a second one.
        await github('PATCH', `${issuesAt}/${made.number}`, { state: 'closed' }).catch(() => null)
        throw error
      }
      if (isPerson(to)) await setWaiting({ number: made.number, labels: [] }, true)
      listeners.register(as)
      return says(`Topic ${made.number} opened in ${label(here)}: ${made.html_url}`, told(to, made.number))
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
      await comment(here.number, writeThreadPostBlock({ session: as, text: `Settled: ${text}` }))
      await setWaiting(here, false)
      await github('PATCH', `${issuesAt}/${here.number}`, { state: 'closed' })
      if (here.parent !== null) await comment(here.parent, writeThreadPostBlock({ session: as, text: `#${here.number} ${here.title}, settled: ${text}` }))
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

    'threads.work': async ({ as, where, brief }) => {
      mayWrite(as)
      const mark = workMark({ step: 'start', id: deps.sessionId ?? '', brief: brief ?? null })
      const { known, here } = await look(where)
      mustBeTopic(here, 'Only a topic is worked on; open one for this first.')
      mustBeOpen(here)
      await comment(here.number, writeThreadPostBlock({ session: as, text: 'Started on this.', work: mark }))
      const up = here.parent === null ? undefined : known.get(here.parent)
      const home = up?.parent == null ? undefined : known.get(up.parent)
      if (up && home && isChannel(up) && slug(up.title) === 'ideas') {
        const general = await find(known, `${home.title}/general`, STARTERS)
        if (general) await put(here, general)
      }
      listeners.register(as)
      return says(`${label(here)}: its record says you are on it.`)
    },

    'threads.stop': async ({ as, where }) => {
      mayWrite(as)
      const mark = workMark({ step: 'stop', id: deps.sessionId ?? '' })
      const { here } = await look(where)
      mustBeTopic(here, 'Only a topic is worked on.')
      mustBeOpen(here)
      await comment(here.number, writeThreadPostBlock({ session: as, text: 'Stopped.', work: mark }))
      listeners.register(as)
      return says(`${label(here)}: its record says you stopped.`)
    },

    'threads.join': async ({ as }) => {
      mayWrite(as)
      if (!isThreadSessionIdBlock(deps.sessionId)) throw new Error('This is for a Claude Code session: its id is not known here.')
      listeners.register(as)
      return says(`This session answers to ${as} in Threads from now on.`)
    },

    'threads.share': async ({ where }) => {
      const { known, here } = await look(where)
      const project = isProject(here) ? here : known.get(here.parent ?? 0)
      const general = project && isProject(project) ? namedIssue(known, isChannel, ['general'], project.number) : undefined
      if (!project || !general) throw new Error('Name a project: thinkspc threads share <project>.')
      const given = weekShareInBlock((await saidIn(general.number)).map(({ body, at }) => ({ ...readThreadPostBlock(body), at })))
      if (!given) return says(`No share of the week is given for ${project.title}. Do not work through its ideas; ${person} gives one in the Build tab, or by saying so.`)
      const now = (deps.now ?? Date.now)()
      // Everyone who worked on the project's topics since, and whoever coordinates it.
      const ids = new Set(listeners.idsOf(given.to))
      for (const issue of known.values()) {
        let up: Issue | undefined = issue
        for (let depth = 0; up && up !== project && depth < 10; depth += 1) up = up.parent === null ? undefined : known.get(up.parent)
        if (up !== project || !isTopic(issue) || issue.posts === 0) continue
        for (const { body, at } of await saidIn(issue.number)) {
          const { work } = readThreadPostBlock(body)
          if (work && (work.step === 'start' || at >= given.at)) ids.add(work.id)
        }
      }
      const used = weekShareUsedBlock(await deps.usageLog(), { since: given.at, sessionIds: [...ids], now })
      if (used.isOver) return says(`The ${given.share}% for ${project.title} was for a week that has ended. Start nothing new; ask ${person} for a share of this one.`)
      const said = `${used.percent.toFixed(1)}% of the week used, of the ${given.share}% ${person} gave ${project.title} on ${given.at.slice(0, 16).replace('T', ' ')} UTC.`
      return says(said, !used.isMeasured ? 'Nothing was measured yet, so take that as not known.' : used.percent >= given.share ? 'It is used up: finish what is under way, start nothing new, and say so.' : 'There is room for the next idea.')
    },

    'threads.result': async ({ as, where, text, checks, review, link, line }) => {
      mayWrite(as)
      const mark = workMark({ step: 'result', id: deps.sessionId ?? '', checks: checks ?? null, review: review ?? null, link: link ?? null })
      if (link && !isThreadResultLinkBlock(link)) throw new Error('--link takes the address of a pull request or a commit on GitHub.')
      const { here } = await look(where)
      mustBeTopic(here, 'Only a topic has a result.')
      mustBeOpen(here)
      if (line && !deps.file) throw new Error('--line needs the vault, which is not known here.')
      // Filed first: a line that is not there is said before anything is posted.
      const filed = line && deps.file ? await deps.file({ line, topic: { number: here.number, title: here.title }, sessions: spellsIn(await saidIn(here.number)) }) : null
      await comment(here.number, writeThreadPostBlock({ session: as, to: settings.person, text, work: mark }))
      await setWaiting(here, true)
      listeners.register(as)
      return says(
        `${label(here)}: the result is there, and it waits for ${person}.`,
        filed ? `It is under "${filed.title}" in So Far.` : 'It is under no line in So Far; --line puts it there.',
      )
    },
  }
}
