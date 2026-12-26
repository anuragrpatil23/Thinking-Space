import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// What the memory guard would end, on made-up programs: nothing is looked at or stopped here, and no real job can be.
const GUARD = join(__dirname, '../electron/resources/this-mac')
const python = (lines: string) => JSON.parse(execFileSync('/usr/bin/python3', ['-B', '-c', `
import sys, json
sys.path.insert(0, ${JSON.stringify(GUARD)})
import memory_guard as guard
did = []
guard.log = lambda *words: did.append(" ".join(map(str, words)))
guard.launchctl = lambda *words: did.append("launchctl " + " ".join(words)) or False
guard.stop = lambda pid, began: did.append(f"stop {pid}") or True
guard.tell = lambda sid, text: did.append(f"tell {sid}: {text}")
guard.asked = lambda: 2 * guard.MEMORY
jobs = {}
guard.pids = lambda: list(jobs)
guard.usage = lambda pid: (jobs[pid][2] * 1e9, jobs[pid][1])
guard.command = lambda pid: (jobs[pid][0], [jobs[pid][0], "x.py"], {"CLAUDE_CODE_SESSION_ID": jobs[pid][3]} if jobs[pid][3] else {})
${lines}
print(json.dumps(did))`], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', HOME: '/nowhere' } })) as string[]

describe.skipIf(process.platform !== 'darwin')('the memory guard', () => {
  it('ends the newest large job of a session, tells it, and warns the one that still runs', () => {
    const did = python(`jobs.update({1: ("/x/python3", 1, 50, "older"), 2: ("/x/python3", 2, 50, "newer"), 3: ("/x/python3", 3, 50, None), 4: ("/x/python3", 4, 2, "small")})\nguard.look()`)
    expect(did.filter(line => line.startsWith('stop '))).toEqual(['stop 2'])
    expect(did.find(line => line.startsWith('tell newer'))).toContain('I stopped the job')
    expect(did.find(line => line.startsWith('tell older'))).toContain('watch out')
    expect(did.join()).toContain('not the person you work for')
  })

  it('takes another program only when there is no Python, and never an app or Claude Code', () => {
    const others = '1: ("/opt/node", 1, 50, "s"), 2: ("/Applications/Thinking Space.app/Contents/MacOS/Thinking Space", 9, 50, "s"), 3: ("/x/claude", 9, 50, "s"), 5: ("/usr/bin/own", 9, 50, None)'
    expect(python(`jobs.update({${others}})\nguard.look()`)).toContain('stop 1')
    expect(python(`jobs.update({${others}, 4: ("/Applications/Xcode.app/Python3.framework/Python", 0, 50, "s")})\nguard.look()`)).toContain('stop 4')
    expect(python('jobs.update({2: ("/Applications/A.app/A", 9, 50, "s")})\nguard.look()')).toEqual([])
  })

  it('has no model to stop when none is linked', () => {
    expect(python('guard.look()').join()).not.toContain('launchctl')
  })
})
