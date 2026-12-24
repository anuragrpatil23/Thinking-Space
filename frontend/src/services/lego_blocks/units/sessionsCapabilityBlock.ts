import { flagWordsBlock } from './commandLineWordsBlock'

// The `sessions.*` capabilities: one Claude Code session starts, steers and
// closes others in iTerm tabs. Only `thinkspc` has the tools
// (scripts/agent/sessionsTools.ts, registered by scripts/agent/wordCommands.ts),
// and it runs with the rights of the shell that called it. In the app the port
// is empty and refuses: a page never types into a terminal
// (docs/contracts/SECURITY.md).

export interface SessionsCapabilityInputs {
  'sessions.new': { name: string; folder?: string; brief?: string; model?: string; worktree?: string }
  'sessions.compact': { name: string }
  'sessions.type': { name: string; text?: string }
  /** One name on each line. */
  'sessions.close': { names: string; anyway?: string }
  'sessions.done': Record<string, never>
  'sessions.restore': { minutes?: string }
}
export type SessionsCapabilityName = keyof SessionsCapabilityInputs
/** `lines` are printed as they are, the errors to stderr, and `exitCode` is the command's: sessions read both. */
export interface SessionsToolResult { report: string; lines: { text: string; isError: boolean }[]; exitCode: number }
export type SessionsCapabilityOutputs = Record<SessionsCapabilityName, SessionsToolResult>

export const SESSIONS_CAPABILITIES_BLOCK: { name: SessionsCapabilityName; description: string; readOnly: boolean }[] = [
  { name: 'sessions.new', description: 'Start a Claude Code session of this name in a new iTerm tab; with a brief file, it reads that and starts on it.', readOnly: false },
  { name: 'sessions.compact', description: 'Type /compact into that session.', readOnly: false },
  { name: 'sessions.type', description: 'Type any text into that session, as if at the keyboard: a slash command runs that way, and does not when it is sent as a message.', readOnly: false },
  { name: 'sessions.close', description: 'End these sessions and close their tabs. One that works, waits for an answer or has files not committed is refused with the reason.', readOnly: false },
  { name: 'sessions.done', description: 'The finished workers, how long idle and the memory they hold; then the idle ones that are not, and why.', readOnly: true },
  { name: 'sessions.restore', description: 'Bring back the sessions that were cut off together last, as when a window was closed by mistake.', readOnly: false },
]

const NEEDED: Record<SessionsCapabilityName, string[]> = {
  'sessions.new': ['name'], 'sessions.compact': ['name'], 'sessions.type': ['name'], 'sessions.close': ['names'], 'sessions.done': [], 'sessions.restore': [],
}

const SAY_WHICH = 'say which session, by its name; thinkspc sessions lists what can be done'

export type SessionsToolsBlock = { [Name in SessionsCapabilityName]: (input: SessionsCapabilityInputs[Name]) => Promise<SessionsToolResult> }

let tools: SessionsToolsBlock | null = null
export function registerSessionsToolsBlock(next: SessionsToolsBlock | null): void { tools = next }

export const isSessionsCapabilityBlock = (name: string): name is SessionsCapabilityName => SESSIONS_CAPABILITIES_BLOCK.some(capability => capability.name === name)

export async function runSessionsCapabilityBlock(name: SessionsCapabilityName, input: unknown): Promise<SessionsToolResult> {
  if (!tools) throw new Error('Sessions are started and closed this way from the command line only: thinkspc sessions.')
  const given = (input ?? {}) as Record<string, unknown>
  for (const field of NEEDED[name]) if (!given[field]) return { report: SAY_WHICH, lines: [{ text: SAY_WHICH, isError: true }], exitCode: 1 }
  for (const [field, value] of Object.entries(given)) if (value !== undefined && typeof value !== 'string') throw new Error(`${field} should be words.`)
  return (tools[name] as (input: unknown) => Promise<SessionsToolResult>)(given)
}

/** Words without a flag, put under theirs. */
export function sessionsArgsBlock(name: SessionsCapabilityName, args: string[]): string[] {
  if (args.some(arg => arg === '--help' || arg === '-h')) return args
  // What is typed is anything, also words that look like a flag.
  if (name === 'sessions.type') return args.slice(0, 2).map((arg, index) => `--${index === 0 ? 'name' : 'text'}=${arg}`)
  const flags = name === 'sessions.new' ? ['--model', '--worktree'] : name === 'sessions.close' ? ['--anyway'] : []
  const unknown = args.find(arg => arg.startsWith('-') && !flags.includes(arg.split('=')[0]))
  if (unknown) throw new Error(`not known: ${unknown}`)
  if (name === 'sessions.close') {
    const names = args.filter(arg => arg !== '--anyway')
    return [...(names.length < args.length ? ['--anyway=true'] : []), ...(names.length > 0 ? [`--names=${names.join('\n')}`] : [])]
  }
  if (args[args.length - 1] === '--model') throw new Error('--model needs a model id')
  return flagWordsBlock(name, { 'sessions.new': ['name', 'folder', 'brief'], 'sessions.compact': ['name'], 'sessions.done': [], 'sessions.restore': ['minutes'] }[name], args, undefined, ['--worktree'])
}
