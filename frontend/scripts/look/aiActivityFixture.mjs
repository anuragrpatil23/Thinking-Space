#!/usr/bin/env node
// Made-up AI sessions for the AI activity page, written as the vault-shared cache the desktop app
// keeps (.thinking-space/ai-activity-cache/v<version>.<YYYY-MM>.json). The web app has no
// transcripts of its own and reads exactly these files, so the page runs its normal path on them.
// Nothing here is real: projects, topics and numbers come from a seeded random.
//
//   node scripts/look/aiActivityFixture.mjs [--days 730] [--per-day 30] [--end ISO] [--out FILE.json]
//   npm run look -- ai-activity --add-files FILE.json
//
// Density: --per-day sessions on a weekday (about 13 chains of 1–4 sittings and 4–5 user messages
// a sitting), a third of that at the weekend. The real cache this was sized against averaged
// 57 sessions and 560 messages a day over its last 90 days, so --per-day 60 is the heavy case.

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const FRONTEND = resolve(new URL('../..', import.meta.url).pathname)
/** The cache's version is read from the app, so a bump there cannot leave this fixture unread. */
const CACHE_VERSION = Number(/const CACHE_VERSION = (\d+)/.exec(readFileSync(`${FRONTEND}/src/services/lego_blocks/integrations/aiActivityCacheBlock.ts`, 'utf8'))[1])
/** The sessions end now: the AI activity bench runs on the real clock (aiActivityBench.mjs). For its
 *  stills (--stills, on the look tool's fixed clock), `--end 2026-12-18T09:00:00`. */
let LAST_DAY = new Date()

const PROJECTS = ['Moon-base', 'Tide-tables', 'Garden-planner', 'Letters', 'Star-atlas', 'Bread-log', 'Kite-design', 'Choir-notes', 'Bike-repair', 'Map-room', 'Owl-survey', 'Paper-boats']
const VERBS = ['Fix', 'Add', 'Tidy', 'Measure', 'Draw', 'Explain', 'Plan', 'Test', 'Rename', 'Move']
/** What is worked on in each project, two things each, in the order of PROJECTS. */
const THINGS = [['the landing pads', 'the air lock drawing'], ['the tide chart', 'the harbour readings'], ['the planting rows', 'the seed list'], ['a letter draft', 'the box of answers'], ['the star list', 'the winter map'], ['the oven times', 'the rye table'], ['the kite frame', 'the bridle knots'], ['the choir parts', 'the song order'], ['the chain guard', 'the spare list'], ['the map legend', 'the hedge walks'], ['the owl counts', 'the box survey'], ['the folding steps', 'the hull test']]
const MODELS = ['claude-opus-5-5', 'claude-sonnet-5-6', 'claude-haiku-5-5']

function seeded(seed) {
  let s = seed
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
}

export function makeAiActivityCache({ days = 730, perDay = 30, end: lastDay = LAST_DAY } = {}) {
  const rows = []
  const rnd = seeded(11)
  const pick = (list) => list[Math.floor(rnd() * list.length)]
  const months = new Map()
  // The Claude usage log (Plan usage): a weekly-limit reading at the end of each Claude sitting,
  // the week's percent climbing with what was spent and starting again at each Sunday 00:30.
  const usage = []
  const WEEKLY_BUDGET_USD = 70
  let weekEnds = 0
  let weekSpent = 0
  let total = 0
  const resetAfter = (ms) => {
    const end = new Date(ms)
    end.setHours(0, 30, 0, 0)
    end.setDate(end.getDate() + ((7 - end.getDay()) % 7 || 7))
    return Math.floor(end.getTime() / 1000)
  }
  let n = 0
  for (let back = days - 1; back >= 0; back--) {
    const day = new Date(lastDay)
    day.setHours(0, 0, 0, 0)
    day.setDate(day.getDate() - back)
    const weekend = day.getDay() === 0 || day.getDay() === 6
    const want = Math.round((weekend ? perDay / 3 : perDay) * (0.7 + rnd() * 0.6))
    // The working day, 8am to 11pm, a few projects at a time. Before nine today has none yet: a session that
    // would end later than now is thrown away and tried again, which at night went on for ever.
    if (back === 0 && lastDay.getTime() - day.getTime() < 9 * 3600_000) break
    let made = 0
    while (made < want) {
      const project = PROJECTS[Math.floor(Math.pow(rnd(), 1.6) * PROJECTS.length)]
      const sittings = 1 + Math.floor(rnd() * 4)
      let at = day.getTime() + (8 + rnd() * 14) * 3600_000
      const model = pick(MODELS)
      for (let i = 0; i < sittings && made < want; i++, made++) {
        const minutes = 4 + Math.floor(rnd() * 70)
        const start = at
        const end = Math.min(start + minutes * 60_000, day.getTime() + 24 * 3600_000 - 60_000)
        if (back === 0 && end > lastDay.getTime()) break
        at = end + (1 + rnd() * 20) * 60_000
        const id = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
        const codex = rnd() < 0.08
        const agent = rnd() < 0.2
        const input = Math.floor(2000 + rnd() * 40000)
        const output = Math.floor(500 + rnd() * 20000)
        const tokens = { input, output, cacheRead: input * 12, cacheCreation: Math.floor(input / 3), cacheCreation1h: 0 }
        const cost = (input * 15 + output * 75) / 1e6
        const steps = Math.max(1, Math.floor(minutes / 10))
        const spendSeries = Array.from({ length: steps }, (_, k) => [Math.floor((start + ((end - start) * (k + 1)) / steps) / 1000), Number(((cost * (k + 1)) / steps).toFixed(4))])
        const title = `${pick(VERBS)} ${pick(THINGS[PROJECTS.indexOf(project)])}`
        const row = {
          path: codex ? `native/codex/${id}.jsonl` : `native/claude/-fixture-${project}/${id}.jsonl`,
          source: codex ? 'codex' : 'claude-code',
          startedIso: new Date(start).toISOString(),
          endedIso: new Date(end).toISOString(),
          project,
          cwd: `/made-up/${project}`,
          userMsgCount: 1 + Math.floor(rnd() * 8),
          topic: title,
          aiTitle: codex ? undefined : title,
          hadClear: i > 0 && rnd() < 0.1,
          mtime: Math.floor(end / 1000),
          tokens,
          tokensByModel: { [codex ? 'gpt-5' : model]: tokens },
          model: codex ? 'gpt-5' : model,
          sessionId: id,
          activeDurationMs: Math.floor((end - start) * (0.5 + rnd() * 0.5)),
          spendSeries: codex ? undefined : spendSeries,
          touchedPaths: [`Projects/${project}/notes.md`],
          ...(agent ? { actor: 'agent', spawned: true } : {}),
        }
        if (!codex) {
          const t = Math.floor(end / 1000)
          if (t >= weekEnds) { weekEnds = resetAfter(end); weekSpent = 0 }
          weekSpent += cost
          total += cost
          usage.push({ t, p: 'claude', sid: id, fh: null, fhr: null, sd: Math.min(100, Math.round((weekSpent / WEEKLY_BUDGET_USD) * 100)), sdr: weekEnds, cost: Number(total.toFixed(4)), model })
        }
        const month = row.startedIso.slice(0, 7)
        if (!months.has(month)) months.set(month, {})
        months.get(month)[row.path] = row
        rows.push(row)
      }
    }
  }
  const files = {}
  for (const [month, sessions] of months) {
    files[`.thinking-space/ai-activity-cache/v${CACHE_VERSION}.${month}.json`] = JSON.stringify({ version: CACHE_VERSION, sessions, updatedAt: Math.floor(lastDay.getTime() / 1000) })
  }
  // The same path as the small fixture's four weeks (fixtureVault.mjs), so this one replaces it.
  files['ai-activity/raw-sessions/claude/usage/fixture.jsonl'] = usage.map((row) => JSON.stringify(row)).join('\n') + '\n'
  return { files, sessions: n, rows }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (name, fallback) => {
    const at = process.argv.indexOf(name)
    return at > 0 ? process.argv[at + 1] : fallback
  }
  if (arg('--end', null)) LAST_DAY = new Date(arg('--end'))
  const { files, sessions } = makeAiActivityCache({ days: Number(arg('--days', 730)), perDay: Number(arg('--per-day', 30)) })
  const out = resolve(arg('--out', 'ai-activity-fixture.json'))
  writeFileSync(out, JSON.stringify(files))
  console.log(`${sessions} made-up sessions in ${Object.keys(files).length - 1} months → ${out}`)
}
