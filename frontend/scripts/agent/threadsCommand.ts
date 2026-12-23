// `thinkspc threads ...` on this computer: its tools put together from the
// person's settings, and what `--help` says. Kept apart from
// capabilityRunner.ts, which is long enough.

import * as fs from 'node:fs'
import { homedir } from 'node:os'
import * as path from 'node:path'
import { readThreadsSettingsBlock, threadsRepoBlock } from '../../electron/src/lego_blocks/threadsSettingsCoreBlock'
import { askGithubBlock, threadsBotTokenBlock, threadsListenersBlock } from '../../src/services/lego_blocks/integrations/threadsBotBlock'
import { createThreadsToolsBlock } from '../../src/services/lego_blocks/integrations/threadsToolsBlock'
import { normalizeProjectsFileBlock } from '../../src/services/lego_blocks/units/projectBlock'
import { fileTopicOrch, lineNamedOrch } from '../../src/services/orchestrators/sessionFilingOrch'
import { projectRegistryFromProjectsBlock } from '../../src/services/lego_blocks/units/projectRegistryBlock'
import { roundsIn, threadsCopy } from './threadRoundsPlace'
import { createThreadRoundsStore } from './threadRoundsStore'
import { keepRounds, type ProjectFolders } from './threadRoundsCommand'
import type { ThreadsToolsBlock } from '../../src/services/lego_blocks/units/threadsCapabilityBlock'

/** The person's projects: every name each goes by, the main one first, and their folders on this computer. */
function readProjectFolders(vaultRoot: string): ProjectFolders[] {
  let raw: string
  try { raw = fs.readFileSync(path.join(vaultRoot, '.thinking-space', 'projects.json'), 'utf-8') } catch { return [] }
  const projects = normalizeProjectsFileBlock(JSON.parse(raw))?.projects ?? []
  const foldersOf = new Map(projectRegistryFromProjectsBlock(projects, vaultRoot).map(({ project, paths }) => [project, paths]))
  return projects.map(({ key, name, aliases }) => ({ key, names: [key, name, ...aliases].filter(Boolean), folders: foldersOf.get(key) ?? [] }))
}

export const readProjectNames = (vaultRoot: string): string[][] => readProjectFolders(vaultRoot).map(({ names }) => names).filter(names => names.length > 0)

/** The status line's readings, this month's and the last one's: a week can begin in either. */
async function readUsageLog(): Promise<string> {
  const folder = path.join(homedir(), '.thinking-space', 'ai-usage-log', 'claude')
  try {
    return fs.readdirSync(folder).filter(name => /^\d{4}-\d{2}\.jsonl$/.test(name)).sort().slice(-2).map(name => fs.readFileSync(path.join(folder, name), 'utf-8')).join('\n')
  } catch { return '' }
}

export function createThreadsTools(vaultRoot: string): ThreadsToolsBlock {
  const settings = readThreadsSettingsBlock()
  const repo = threadsRepoBlock(settings.repo)
  if (!repo) throw new Error('No repository is chosen for conversations: Settings, Projects, Conversations on GitHub.')
  const sessionId = process.env.CLAUDE_CODE_SESSION_ID
  const listeners = threadsListenersBlock(settings.botFolder, sessionId)
  return createThreadsToolsBlock({
    settings,
    repo,
    sessionId,
    github: async (method, below, body) => askGithubBlock(fetch, await threadsBotTokenBlock(settings.botFolder, repo, fetch), method, below, body),
    projects: async () => readProjectNames(vaultRoot),
    usageLog: readUsageLog,
    // From the folder the command was given in; the wrapper of the repository changes it.
    readFile: async file => fs.promises.readFile(path.resolve(process.env.THINKSPC_CALLER_CWD || process.cwd(), file), 'utf-8'),
    hasFile: async file => fs.promises.stat(path.join(vaultRoot, file)).then(found => found.isFile(), () => false),
    mustBeLine: lineNamedOrch,
    file: fileTopicOrch,
    listeners,
    rounds: async (topic) => {
      const copy = await threadsCopy(settings.repo)
      if (copy === null) return []
      const store = createThreadRoundsStore(roundsIn(copy))
      return (await store.list(topic)).map(round => ({ ...round, folder: store.folderOf(topic) }))
    },
    keepRounds: async (given, topicOf, settledAt) => keepRounds(given, { copy: await threadsCopy(settings.repo), projects: readProjectFolders(vaultRoot), keepOff: settings.keepOff ?? [], nameOf: listeners.nameOf, topicOf, settledAt }),
  })
}

export const THREADS_COMMAND_EXAMPLES: Record<string, string[]> = {
  'threads.open': ['thinkspc threads open', 'thinkspc threads open my-project/ideas'],
  'threads.read': ['thinkspc threads read 12', 'thinkspc threads read my-project/general'],
  'threads.brief': ['thinkspc threads brief 12'],
  'threads.round': ['thinkspc threads round -'],
  'threads.post': ['thinkspc threads post 12 "It works on the phone too." --as my-session', 'thinkspc threads post 12 - --as my-session --to other-session < words.md'],
  'threads.topic': ['thinkspc threads topic my-project/ideas "A smaller sidebar" "Could it fold away?" --as my-session', 'thinkspc threads topic my-project/ideas "A smaller sidebar" "It should fold away." --as my-session --brief briefs/sidebar.md'],
  'threads.move': ['thinkspc threads move 12 my-project/general --as my-session'],
  'threads.settle': ['thinkspc threads settle 12 "We keep both." --as my-session'],
  'threads.channel': ['thinkspc threads channel my-project/design'],
  'threads.work': ['thinkspc threads work 12 --as my-session --brief briefs/sidebar.md', 'thinkspc threads work 12 --as my-session --instead-of w-gone'],
  'threads.stop': ['thinkspc threads stop 12 --as my-session', 'thinkspc threads stop 12 --as my-project-coordinator --instead-of w-gone'],
  'threads.line': ['thinkspc threads line 12 my-project-und-sidebar --as my-session'],
  'threads.join': ['thinkspc threads join --as my-project-coordinator'],
  'threads.state': ['thinkspc threads state 12 - --as my-session < state.md'],
  'threads.fix': ['thinkspc threads fix 12 "The line is too thick on a phone." --by Ada --as my-session'],
  'threads.pause': ['thinkspc threads pause 12 - --as my-session < state.md'],
  'threads.remind': ['thinkspc threads remind 12 2027-01-04 --as my-session'],
  'threads.give': ['thinkspc threads give 12 --share 3 --for 1h --as my-session'],
  'threads.share': ['thinkspc threads share 12', 'thinkspc threads share my-project'],
  'threads.result': ['thinkspc threads result 12 "It folds away." --as my-session --checks "All pass" --link https://github.com/me/app/pull/7'],
}

type Field = { flag: string; required: boolean; note?: string }
const AS: Field = { flag: 'as', required: true, note: "this session's own name; it stands at the top of the post, because every session posts through one bot" }
const TOPIC: Field = { flag: 'where', required: true, note: 'the number of a topic; the flag itself can be left out' }
const PLACE: Field = { flag: 'where', required: true, note: 'the number of a topic, or a channel: my-project/ideas, my-project (its general), or ideas for what is in no project; the flag itself can be left out' }
const TO: Field = { flag: 'to', required: false, note: 'the person, who then sees that it waits for them; or a session that a message cannot reach. In topics only' }
const LINE: Field = { flag: 'line', required: false, note: 'the key of the line in So Far this belongs under; `thinkspc ai_activity.undertakings.list` shows them' }
const BRIEF: Field = { flag: 'brief', required: false, note: 'the file the work is done from; it is attached to the topic on GitHub, so nothing secret may be in it' }
const text = (note: string): Field => ({ flag: 'text', required: true, note: `${note}; the flag itself can be left out, and - reads it from stdin` })

export const THREADS_COMMAND_FIELDS: Record<string, Field[]> = {
  'threads.open': [{ ...PLACE, required: false }],
  'threads.read': [PLACE, { flag: 'all', required: false, note: 'also what was said before where it stands was written' }],
  'threads.brief': [TOPIC],
  'threads.round': [text('what Claude Code gives a Stop hook')],
  'threads.post': [PLACE, text('the words, the answer or the question first; several points go in a list, one per line'), AS, TO],
  'threads.topic': [PLACE, { flag: 'title', required: true }, text('the opening post'), AS, TO, LINE, BRIEF],
  'threads.move': [TOPIC, { flag: 'into', required: true, note: 'a topic or a channel' }, AS],
  'threads.settle': [TOPIC, text('the answer'), AS],
  'threads.channel': [{ flag: 'where', required: true, note: '<project>/<channel>. general and ideas appear by themselves at their first post' }],
  'threads.work': [TOPIC, AS, BRIEF, { flag: 'insteadOf', required: false, note: 'the session this one takes the topic over from: it handed it over, or is gone' }, LINE],
  'threads.stop': [TOPIC, AS, { flag: 'insteadOf', required: false, note: 'say it for another session, which is gone' }],
  'threads.state': [TOPIC, text('one sentence for the person, then "- " lists under ## Next, ## To decide, ## Done and ## Files'), AS],
  'threads.fix': [TOPIC, text('what is to change, in the words it was asked in'), AS, { flag: 'by', required: false, note: 'who asked: the person, or a session; without it, this session' }],
  'threads.pause': [TOPIC, text('where it stands, as in threads state'), AS],
  'threads.remind': [TOPIC, { flag: 'on', required: true, note: 'the day, 2027-01-04; or none, to take it back' }, AS],
  'threads.give': [TOPIC, { flag: 'share', required: false, note: 'percent of the week, as the person said it: 3' }, { flag: 'for', required: false, note: 'how long, from now: 1h, 45m or 1h30m' }, AS],
  'threads.line': [TOPIC, { ...LINE, required: true }, AS],
  'threads.join': [AS],
  'threads.share': [{ flag: 'where', required: true, note: 'the number of a topic, or a project; the flag itself can be left out' }],
  'threads.result': [
    TOPIC, text('what came of it'), AS,
    { flag: 'checks', required: false, note: 'what was checked, and how it went; 300 characters at most' },
    { flag: 'review', required: false, note: 'what a review found; 300 characters at most' },
    { flag: 'link', required: false, note: 'a pull request or a commit on GitHub' },
    { flag: 'file', required: false, note: 'what you made, by its path in the vault: a book, a note, a drawing. The person opens it with a click' },
    { ...LINE, note: `${LINE.note}. Left out, it is the line the topic is under already` },
  ],
}
