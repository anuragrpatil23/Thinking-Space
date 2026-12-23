// The `threads.*` capabilities: conversations between the person and their AI
// sessions, kept as issues in a private GitHub repository of theirs. As with
// drawings, only `thinkspc` has the tools (integrations/threadsToolsBlock.ts,
// registered by scripts/agent/capabilityRunner.ts): they sign in as the
// sessions' bot, whose key no page may use. A page has githubThreadsOrch.

import { flagWordsBlock } from './commandLineWordsBlock'

type As = { as: string }
type Where = { where: string }
export interface ThreadsCapabilityInputs {
  'threads.open': Partial<Where>
  'threads.read': Where & { all?: boolean | string }
  'threads.brief': Where
  'threads.round': { text: string }
  'threads.post': As & Where & { text: string; to?: string }
  'threads.topic': As & Where & { title: string; text: string; to?: string; line?: string; brief?: string }
  'threads.move': As & Where & { into: string }
  'threads.settle': As & Where & { text: string }
  'threads.channel': Where
  'threads.work': As & Where & { brief?: string; insteadOf?: string; line?: string }
  'threads.stop': As & Where & { insteadOf?: string }
  'threads.state': As & Where & { text: string }
  'threads.fix': As & Where & { text: string; by?: string }
  'threads.pause': As & Where & { text: string }
  'threads.remind': As & Where & { on: string }
  'threads.give': As & Where & { share?: string; for?: string }
  'threads.past': As & Where & { text: string; session: string; from: string; until: string }
  'threads.line': As & Where & { line: string }
  'threads.join': As
  'threads.share': Where
  'threads.result': As & Where & { text: string; checks?: string; review?: string; link?: string; file?: string; line?: string }
}
export type ThreadsCapabilityName = keyof ThreadsCapabilityInputs
/** `report` is what a person or a model reads; the command prints it as it is. */
export interface ThreadsToolResult { report: string }
export type ThreadsCapabilityOutputs = Record<ThreadsCapabilityName, ThreadsToolResult>

export const THREADS_CAPABILITIES_BLOCK: { name: ThreadsCapabilityName; description: string; readOnly: boolean }[] = [
  { name: 'threads.open', description: 'The open topics in Threads, as a tree: everywhere, or inside one place.', readOnly: true },
  { name: 'threads.read', description: 'A topic or channel in Threads: the path down to it, then its conversation.', readOnly: true },
  { name: 'threads.brief', description: 'The brief a topic was opened with, or the latest a session started from; reading the topic leaves it out.', readOnly: true },
  { name: 'threads.round', description: 'Run by a hook at the end of a turn, not by hand: keeps what the session showed the person, on this computer only.', readOnly: false },
  { name: 'threads.post', description: 'Post in a channel or topic.', readOnly: false },
  { name: 'threads.topic', description: 'Open a topic inside a channel or topic.', readOnly: false },
  { name: 'threads.move', description: 'Put a topic, with all it holds, somewhere else.', readOnly: false },
  { name: 'threads.settle', description: 'Close a topic with its answer, which is also posted one level up.', readOnly: false },
  { name: 'threads.channel', description: 'Make a channel in a project. Only when the person asks for one.', readOnly: false },
  { name: 'threads.work', description: 'Say this session starts on a topic; it moves from its project\'s ideas to its general. Refused while another session is on it.', readOnly: false },
  { name: 'threads.stop', description: 'Say this session stopped on a topic without a result; what was an idea goes back to ideas.', readOnly: false },
  { name: 'threads.past', description: 'Write down a session that did what a topic is about before the topic was there.', readOnly: false },
  { name: 'threads.line', description: 'Put a topic, also a settled one, under a line of So Far, with the sessions that worked on it.', readOnly: false },
  { name: 'threads.join', description: 'Be woken under this name when someone in Threads waits for this session; posting does the same.', readOnly: false },
  { name: 'threads.state', description: 'Write where the work on a topic stands, in place of what stood there: whoever goes on starts from it.', readOnly: false },
  { name: 'threads.fix', description: 'Write down what the person, or whoever looked at the work, wants changed in it. The topic then shows each round: what came of it, what was to change, what came of that.', readOnly: false },
  { name: 'threads.pause', description: 'Set a topic aside for later, with where it stands.', readOnly: false },
  { name: 'threads.remind', description: 'Have a topic wait for the person from a day on.', readOnly: false },
  { name: 'threads.give', description: 'Write down the part of the week and the time the person gave this session for a topic.', readOnly: false },
  { name: 'threads.share', description: 'How much is left of what a topic was given, of the week and of the time; or of what a project\'s coordinator may use for its ideas.', readOnly: true },
  { name: 'threads.result', description: 'Post what came of a topic, for the person to look at.', readOnly: false },
]

/** What may be written without its flag, in this order: `threads post 12 "words"`. */
export const THREADS_POSITIONS_BLOCK: Record<ThreadsCapabilityName, string[]> = {
  'threads.open': ['where'],
  'threads.read': ['where'],
  'threads.brief': ['where'],
  'threads.round': ['text'],
  'threads.post': ['where', 'text'],
  'threads.topic': ['where', 'title', 'text'],
  'threads.move': ['where', 'into'],
  'threads.settle': ['where', 'text'],
  'threads.channel': ['where'],
  'threads.work': ['where'],
  'threads.stop': ['where'],
  'threads.state': ['where', 'text'],
  'threads.fix': ['where', 'text'],
  'threads.pause': ['where', 'text'],
  'threads.remind': ['where', 'on'],
  'threads.give': ['where'],
  'threads.past': ['where', 'text'],
  'threads.line': ['where', 'line'],
  'threads.join': [],
  'threads.share': ['where'],
  'threads.result': ['where', 'text'],
}

export type ThreadsToolsBlock = { [Name in ThreadsCapabilityName]: (input: ThreadsCapabilityInputs[Name]) => Promise<ThreadsToolResult> }

let tools: ThreadsToolsBlock | null = null
export function registerThreadsToolsBlock(next: ThreadsToolsBlock | null): void { tools = next }

export const isThreadsCapabilityBlock = (name: string): name is ThreadsCapabilityName => THREADS_CAPABILITIES_BLOCK.some(capability => capability.name === name)

export async function runThreadsCapabilityBlock(name: ThreadsCapabilityName, input: unknown): Promise<ThreadsToolResult> {
  if (!tools) throw new Error('Sessions post in Threads from the command line: thinkspc threads.')
  const given = Object.fromEntries(Object.entries((input ?? {}) as Record<string, unknown>).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]))
  const isRead = THREADS_CAPABILITIES_BLOCK.some(capability => capability.name === name && capability.readOnly)
  const needed = name === 'threads.open' ? [] : [...THREADS_POSITIONS_BLOCK[name], ...(isRead || name === 'threads.channel' || name === 'threads.round' ? [] : ['as'])]
  for (const field of needed) {
    if (!given[field]) throw new Error(field === 'as' ? 'Say who is posting: --as <your session name>.' : `Missing required field: ${field}`)
  }
  for (const [field, value] of Object.entries(given)) if (value !== undefined && typeof value !== 'string') throw new Error(`${field} should be words.`)
  return (tools[name] as (input: unknown) => Promise<ThreadsToolResult>)(given)
}

/** Words without a flag, put under theirs. `-` for the text means it comes on stdin. */
export const threadsArgsBlock = (name: ThreadsCapabilityName, args: string[]): string[] => flagWordsBlock(name, THREADS_POSITIONS_BLOCK[name], args, 'text', name === 'threads.read' ? ['--all'] : [])
