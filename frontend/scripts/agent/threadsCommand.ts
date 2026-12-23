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
import { fileTopicOrch } from '../../src/services/orchestrators/sessionFilingOrch'
import type { ThreadsToolsBlock } from '../../src/services/lego_blocks/units/threadsCapabilityBlock'

/** Every name each of the person's projects goes by, the main one first. */
export function readProjectNames(vaultRoot: string): string[][] {
  let raw: string
  try { raw = fs.readFileSync(path.join(vaultRoot, '.thinking-space', 'projects.json'), 'utf-8') } catch { return [] }
  return (normalizeProjectsFileBlock(JSON.parse(raw))?.projects ?? [])
    .map(project => [project.key, project.name, ...project.aliases].filter(Boolean))
    .filter(names => names.length > 0)
}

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
  return createThreadsToolsBlock({
    settings,
    repo,
    sessionId,
    github: async (method, below, body) => askGithubBlock(fetch, await threadsBotTokenBlock(settings.botFolder, repo, fetch), method, below, body),
    projects: async () => readProjectNames(vaultRoot),
    usageLog: readUsageLog,
    file: fileTopicOrch,
    listeners: threadsListenersBlock(settings.botFolder, sessionId),
  })
}

export const THREADS_COMMAND_EXAMPLES: Record<string, string[]> = {
  'threads.open': ['thinkspc threads open', 'thinkspc threads open my-project/ideas'],
  'threads.read': ['thinkspc threads read 12', 'thinkspc threads read my-project/general'],
  'threads.post': ['thinkspc threads post 12 "It works on the phone too." --as my-session', 'thinkspc threads post 12 - --as my-session --to other-session < words.md'],
  'threads.topic': ['thinkspc threads topic my-project/ideas "A smaller sidebar" "Could it fold away?" --as my-session'],
  'threads.move': ['thinkspc threads move 12 my-project/general --as my-session'],
  'threads.settle': ['thinkspc threads settle 12 "We keep both." --as my-session'],
  'threads.channel': ['thinkspc threads channel my-project/design'],
  'threads.work': ['thinkspc threads work 12 --as my-session --brief briefs/sidebar.md', 'thinkspc threads work 12 --as my-session --instead-of w-gone'],
  'threads.stop': ['thinkspc threads stop 12 --as my-session', 'thinkspc threads stop 12 --as my-project-coordinator --instead-of w-gone'],
  'threads.join': ['thinkspc threads join --as my-project-coordinator'],
  'threads.share': ['thinkspc threads share my-project'],
  'threads.result': ['thinkspc threads result 12 "It folds away." --as my-session --checks "All pass" --link https://github.com/me/app/pull/7'],
}

type Field = { flag: string; required: boolean; note?: string }
const AS: Field = { flag: 'as', required: true, note: "this session's own name; it stands at the top of the post, because every session posts through one bot" }
const TOPIC: Field = { flag: 'where', required: true, note: 'the number of a topic; the flag itself can be left out' }
const PLACE: Field = { flag: 'where', required: true, note: 'the number of a topic, or a channel: my-project/ideas, my-project (its general), or ideas for what is in no project; the flag itself can be left out' }
const TO: Field = { flag: 'to', required: false, note: 'who should look: a session, or the person, who then sees that it waits for them. In topics only' }
const text = (note: string): Field => ({ flag: 'text', required: true, note: `${note}; the flag itself can be left out, and - reads it from stdin` })

export const THREADS_COMMAND_FIELDS: Record<string, Field[]> = {
  'threads.open': [{ ...PLACE, required: false }],
  'threads.read': [PLACE],
  'threads.post': [PLACE, text('the words'), AS, TO],
  'threads.topic': [PLACE, { flag: 'title', required: true }, text('the opening post'), AS, TO],
  'threads.move': [TOPIC, { flag: 'into', required: true, note: 'a topic or a channel' }, AS],
  'threads.settle': [TOPIC, text('the answer'), AS],
  'threads.channel': [{ flag: 'where', required: true, note: '<project>/<channel>. general and ideas appear by themselves at their first post' }],
  'threads.work': [TOPIC, AS, { flag: 'brief', required: false, note: 'the file the session works from' }, { flag: 'insteadOf', required: false, note: 'the session this one takes the topic over from: it handed it over, or is gone' }],
  'threads.stop': [TOPIC, AS, { flag: 'insteadOf', required: false, note: 'say it for another session, which is gone' }],
  'threads.join': [AS],
  'threads.share': [{ flag: 'where', required: true, note: 'a project; the flag itself can be left out' }],
  'threads.result': [
    TOPIC, text('what came of it'), AS,
    { flag: 'checks', required: false, note: 'what was checked, and how it went; 300 characters at most' },
    { flag: 'review', required: false, note: 'what a review found; 300 characters at most' },
    { flag: 'link', required: false, note: 'a pull request or a commit on GitHub' },
    { flag: 'line', required: false, note: 'the key of the line in So Far this belongs under; `thinkspc ai_activity.undertakings.list` shows them' },
  ],
}
