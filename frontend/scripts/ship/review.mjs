// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// The review the tool has made itself: a new Claude that sees only the change, not the conversation it came from.
// It may read and nothing else. For a person who works with one Claude, this is the second pair of eyes.

import { spawnSync } from 'node:child_process'

const READ_ONLY = ['Read', 'Grep', 'Glob', 'Bash(git diff:*)', 'Bash(git show:*)', 'Bash(git log:*)']

export function briefFor(changes) {
  return `Review a finished change before it goes into the app this person uses every day. You did not write it. You may read; change nothing.

See the change with:
${changes.map(({ where, from, to }) => `  git -C "${where}" ${from ? `diff ${from} ${to}` : `log --stat ${to}`}`).join('\n')}
Read around it as much as you need, no more.

Look only for what would hurt: something that worked and breaks, text or files that could be lost, a mistake on the first real use, something that asks the network or the computer for more than it says, and a rule in CLAUDE.md or docs/contracts that it goes against. Leave out taste and wishes. What you report must be real: say where, and what the person would see happen.

End with a line of its own, exactly PASS or exactly CHANGES NEEDED.`
}

/** The last line decides; no such line is no pass. */
export function verdictIn(said) {
  const last = said.trim().split('\n').at(-1)?.replace(/[*`_.]/g, '').trim()
  return last === 'PASS' ? true : last === 'CHANGES NEEDED' ? false : null
}

export function freshReview(changes, cwd) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^CLAUDE(CODE$|_CODE_|_PID$)/.test(name)))
  const done = spawnSync('claude', ['-p', briefFor(changes), '--allowedTools', ...READ_ONLY, '--disallowedTools', 'Edit', 'Write', 'NotebookEdit', 'Agent', '--no-session-persistence'], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26 })
  if (done.error) throw new Error(`claude could not be started: ${done.error.message}`)
  return { said: done.stdout.trim(), isPassed: done.status === 0 ? verdictIn(done.stdout) : null }
}
