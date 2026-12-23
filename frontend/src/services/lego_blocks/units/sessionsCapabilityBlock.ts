import { flagWordsBlock } from './commandLineWordsBlock'

// The `sessions.*` capabilities: one Claude Code session starts, steers and
// closes others in iTerm tabs. Only `thinkspc` has the tools
// (scripts/agent/sessionsTools.ts, registered by scripts/agent/wordCommands.ts),
// and it runs with the rights of the shell that called it. In the app the port
// is empty and refuses: a page never types into a terminal
// (docs/contracts/SECURITY.md).

type Names = { names: string }
export interface SessionsCapabilityInputs {
  'sessions.new': { name: string; folder: string; brief?: string; model?: string; window?: string; compactAt?: string }
  'sessions.type': { name: string; text: string }
  /** One name on each line. */
  'sessions.close': Names & { anyway?: string }
  'sessions.done': Record<string, never>
  'sessions.restore': Partial<Names> & { compactAt?: string }
}
export type SessionsCapabilityName = keyof SessionsCapabilityInputs
/** `report` is what a person or a model reads; the command prints it as it is. */
export interface SessionsToolResult { report: string }
export type SessionsCapabilityOutputs = Record<SessionsCapabilityName, SessionsToolResult>

export const SESSIONS_CAPABILITIES_BLOCK: { name: SessionsCapabilityName; description: string; readOnly: boolean }[] = [
  { name: 'sessions.new', description: 'Start a Claude Code session of this name in a new iTerm tab, at work on a brief.', readOnly: false },
  { name: 'sessions.type', description: 'Type a line into an open session, as if at the keyboard: a slash command such as /compact runs that way, and does not when it is sent as a message.', readOnly: false },
  { name: 'sessions.close', description: 'End sessions and close their tabs. One that works, waits for an answer or has files not committed stays, with the reason.', readOnly: false },
  { name: 'sessions.done', description: 'The finished workers, how long they are idle and the memory they hold; then the idle ones that are not finished, and why.', readOnly: true },
  { name: 'sessions.restore', description: 'The sessions that ended in the last day, those that ended together side by side; with names, bring those back.', readOnly: false },
]

const POSITIONS: Record<SessionsCapabilityName, string[]> = {
  'sessions.new': ['name', 'folder', 'brief'],
  'sessions.type': ['name', 'text'],
  'sessions.close': ['names'],
  'sessions.done': [],
  'sessions.restore': ['names'],
}
const NEEDED: Record<SessionsCapabilityName, string[]> = { ...POSITIONS, 'sessions.new': ['name', 'folder'], 'sessions.restore': [] }

export type SessionsToolsBlock = { [Name in SessionsCapabilityName]: (input: SessionsCapabilityInputs[Name]) => Promise<SessionsToolResult> }

let tools: SessionsToolsBlock | null = null
export function registerSessionsToolsBlock(next: SessionsToolsBlock | null): void { tools = next }

export const isSessionsCapabilityBlock = (name: string): name is SessionsCapabilityName => SESSIONS_CAPABILITIES_BLOCK.some(capability => capability.name === name)

export async function runSessionsCapabilityBlock(name: SessionsCapabilityName, input: unknown): Promise<SessionsToolResult> {
  if (!tools) throw new Error('Sessions are started and closed this way from the command line only: thinkspc sessions.')
  const given = (input ?? {}) as Record<string, unknown>
  for (const field of NEEDED[name]) if (!given[field]) throw new Error(`Missing required field: ${field}`)
  for (const [field, value] of Object.entries(given)) if (value !== undefined && typeof value !== 'string') throw new Error(`${field} should be words.`)
  return (tools[name] as (input: unknown) => Promise<SessionsToolResult>)(given)
}

/** Words without a flag, put under theirs. `close` and `restore` take as many names as are given. */
export function sessionsArgsBlock(name: SessionsCapabilityName, args: string[]): string[] {
  const takesMany = POSITIONS[name][0] === 'names'
  const words = flagWordsBlock(name, takesMany ? args.map(() => 'names') : POSITIONS[name], args, undefined, name === 'sessions.close' ? ['--anyway'] : [])
  if (!takesMany) return words
  const names = words.filter(word => word.startsWith('--names=')).map(word => word.slice('--names='.length))
  return [...words.filter(word => !word.startsWith('--names=')), ...(names.length > 0 ? [`--names=${names.join('\n')}`] : [])]
}
