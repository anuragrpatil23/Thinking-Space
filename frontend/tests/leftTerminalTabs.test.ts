// The iTerm tabs an ended Claude Code session left (docs/contracts/SECURITY.md):
// told from what runs there, the shell's folder and the tab's title.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createClaudeSessionTabsBlock } from '../electron/src/lego_blocks/claudeSessionTabsBlock'

const A = 'aaaaaaaa-1111-4111-8111-111111111111'
const B = 'bbbbbbbb-2222-4222-8222-222222222222'
const C = 'cccccccc-3333-4333-8333-333333333333'
const tabId = (n: number) => `${String(n).repeat(8)}-AAAA-4AAA-8AAA-AAAAAAAAAAAA`
let root: string
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'left-tabs-'))); mkdirSync(join(root, 'projects')) })
afterEach(() => rmSync(root, { recursive: true, force: true }))

function transcript(id: string, folder: string, entries: object[], at = '2026-12-10T10:00:00Z') {
  const home = join(root, 'projects', folder.replace(/[^A-Za-z0-9]/g, '-'))
  mkdirSync(home, { recursive: true })
  writeFileSync(join(home, `${id}.jsonl`), entries.map(entry => JSON.stringify(entry)).join('\n'))
  utimesSync(join(home, `${id}.jsonl`), new Date(at), new Date(at))
}
interface Tab { title: string; folder: string; runs?: string[] }
/** Tab n is on ttys00n, its shell is process n0 and a helper of that n1. */
function setUp(tabs: Tab[]) {
  const selected: string[] = []
  const block = createClaudeSessionTabsBlock({
    sessionsDir: join(root, 'sessions'), transcriptsDir: () => join(root, 'projects'), launchDir: join(root, 'launch'), limitStopIn: async () => null, isAlive: () => true, homeFolder: '/Users/me',
    run: async (program, args, script = '') => {
      if (program === '/bin/ps') return tabs.flatMap(({ runs = [] }, i) => ['/usr/bin/login', '-zsh', '-zsh', '/x/gitstatusd-darwin-arm64', ...runs].map((name, k) => `${i + 1}${[9, 0, 1, 2, 3][k]} ttys00${i + 1} ${name}`)).join('\n')
      if (program === '/usr/sbin/lsof') return args[4].split(',').map(pid => `p${pid}\nfcwd\nn${pid.endsWith('0') ? tabs[Number(pid[0]) - 1].folder : '/'}`).join('\n')
      if (script.includes('unique id')) return tabs.map(({ title }, i) => [`/dev/ttys00${i + 1}`, tabId(i + 1), i + 1, title].join('\t')).filter(line => args.includes(line.split('\t')[0])).join('\n')
      selected.push(args[1])
      return 'shown'
    },
  })
  return { block, selected }
}
const said = { type: 'user', cwd: '/code/garden' }

describe('tabs an ended session left', () => {
  it('are found with the conversation their title names, or without one', async () => {
    transcript(A, '/code/garden', [said, { type: 'ai-title', aiTitle: 'Seed order' }])
    transcript(B, '/code/garden', [said, { type: 'ai-title', aiTitle: 'Older words' }, { type: 'ai-title', aiTitle: 'Seed order' }], '2026-12-12T10:00:00Z')
    // Named the same, later, with nothing said in it.
    transcript(C, '/code/garden', [{ type: 'ai-title', aiTitle: 'Seed order' }], '2026-12-13T10:00:00Z')
    const { block } = setUp([{ title: '✳ Seed order (-zsh)', folder: '/code/garden' }, { title: '..code/garden (-zsh)', folder: '/code/garden' }])
    expect(await block.leftTabs()).toEqual({ ok: true, value: [
      { id: tabId(1), title: 'Seed order', folder: '/code/garden', place: 1, session: { id: B, lastActiveAt: '2026-12-12T10:00:00.000Z' } },
      { id: tabId(2), title: null, folder: '/code/garden', place: 2, session: null },
    ] })
  })

  it('are not those where something runs, a new tab at home, or a folder Claude Code never ran in', async () => {
    transcript(A, '/code/garden', [said])
    transcript(B, '/Users/me', [said])
    const { block } = setUp([{ title: 'tutor (claude)', folder: '/code/garden', runs: ['claude'] }, { title: '~ (-zsh)', folder: '/Users/me' }, { title: 'Seed order (-zsh)', folder: '/code/elsewhere' }])
    expect(await block.leftTabs()).toEqual({ ok: true, value: [] })
  })

  it('are gone to by their id while they are such a tab, and nothing else is', async () => {
    transcript(A, '/code/garden', [said])
    const { block, selected } = setUp([{ title: '~', folder: '/code/garden' }, { title: 'tutor', folder: '/code/garden', runs: ['claude'] }])
    expect(await block.showLeftTab(tabId(1))).toEqual({ ok: true, value: 'went-to-tab' })
    for (const other of [tabId(2), tabId(3), '/dev/ttys001', '', null]) expect((await block.showLeftTab(other)).ok).toBe(false)
    expect(selected).toEqual(['/dev/ttys001'])
  })
})
