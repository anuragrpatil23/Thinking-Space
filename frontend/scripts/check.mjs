#!/usr/bin/env node
// `npm run check`: every check a change must pass, run side by side instead of one after another.
// The same checks as before (types for the app and the tests, the Electron types, lint, the personal
// tab rules, every test). The tests are one run, not several parts: each part read the whole app for itself, and
// only one of them could leave its times, by which the slowest files start first. A green run is a few lines;
// a red one says what broke, short (what-failed.mjs), and where the whole of it is.
// One runs at a time on a computer, and commits that passed are not checked again (one-check.mjs); `--again` does.

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { cpus, setPriority } from 'node:os'
import { resolve } from 'node:path'
import { whatFailed } from './what-failed.mjs'
import { passedBefore, rememberPass, waitForTurn, whatStandsHere } from './one-check.mjs'

const FRONTEND = resolve(new URL('..', import.meta.url).pathname)
const PRIVATE = 'src/personal_extension/thinkingspace-personal'
// A core for vitest itself and one for the types; the person's own programs go first by setPriority.
const AT_ONCE = Math.max(1, cpus().length - 2)

// npm, npx and vitest set a title of their own; quiet-process-title.mjs says why they may not here.
const NODE_OPTIONS = [process.env.NODE_OPTIONS, `--import=${new URL('./quiet-process-title.mjs', import.meta.url).href}`].filter(Boolean).join(' ')

const jobs = [
  ['types', 'npx', ['tsc', '--noEmit', '-p', 'tsconfig.tests.json']],
  ['electron types', 'npx', ['tsc', '--noEmit'], { cwd: resolve(FRONTEND, 'electron') }],
  ['lint', 'npx', ['eslint', '.', '--quiet', '--pass-on-unpruned-suppressions', '--cache', '--cache-strategy', 'content', '--cache-location', '.cache/eslint/']],
  ['personal tabs', 'node', ['scripts/personal-tabs-check.mjs']],
  ['engines', 'node', ['scripts/bundle-engines.mjs', '--out', '.cache/engines']],
  ['tests', 'npx', ['vitest', 'run', `--maxWorkers=${AT_ONCE}`, '--minWorkers=1']],
]
// Counts that may only go down. They go first, because what became lower is saved (lower-baseline.mjs) and the
// tests read it. The private folder keeps its own lists; most checkouts do not have it.
const counts = [
  ['sizes', 'node', ['scripts/file-size.mjs', '--check']],
  ['style', 'node', ['scripts/style-drift.mjs', '--check']],
  ['layers', 'node', ['scripts/layers.mjs', '--check']],
  ['heavy code', 'node', ['scripts/heavy-code.mjs', '--check']],
  ...[
    ['private sizes', 'file-size.mjs', 'fileSizeBaseline.json'],
    ['private style', 'style-drift.mjs', 'styleDriftBaseline.json'],
    ['private layers', 'layers.mjs', 'layersBaseline.json'],
    ['past the kit', 'kit-past.mjs', 'kitPastBaseline.json'],
    ['private heavy', 'heavy-code.mjs', 'heavyCodeBaseline.json'],
  ].filter(([, , list]) => existsSync(resolve(FRONTEND, PRIVATE, 'tests', list)))
    .map(([name, script, list]) => [name, 'node', [`scripts/${script}`, '--root', PRIVATE, '--baseline', `${PRIVATE}/tests/${list}`, '--check']]),
]

const LOGS = resolve(FRONTEND, '.cache/check')
const isShared = !process.env.CI
const REPOSITORIES = [resolve(FRONTEND, '..'), resolve(FRONTEND, PRIVATE), resolve(FRONTEND, 'src/personal_extension/my-tabs')]
const here = isShared ? whatStandsHere(REPOSITORIES) : null
const stopIfPassed = () => {
  const pass = process.argv.includes('--again') ? null : passedBefore(here)
  if (!pass) return
  console.log(`all passed before: these exact commits (${here}), at ${new Date(pass.at).toTimeString().slice(0, 5)} in ${pass.folder}\nnothing was run; npm run check -- --again runs it all the same`)
  process.exit(0)
}
if (isShared) {
  stopIfPassed()
  await waitForTurn(FRONTEND)
  stopIfPassed() // the one it waited for may have been these very commits
  setPriority(5) // the person at this computer goes first
}

const started = Date.now()
const run = ([name, cmd, args, opts = {}]) => new Promise((done) => {
  const t0 = Date.now()
  const child = spawn(cmd, args, { cwd: opts.cwd ?? FRONTEND, env: { ...process.env, FORCE_COLOR: '0', NODE_OPTIONS } })
  let out = ''
  child.stdout.on('data', (d) => { out += d })
  child.stderr.on('data', (d) => { out += d })
  child.on('error', (error) => { out += `could not start ${cmd}: ${error.message}\n` })
  child.on('close', (code, signal) => {
    if (!out.trim()) out = `ended with ${signal ? `signal ${signal}` : `exit code ${code}`} and printed nothing`
    const secs = ((Date.now() - t0) / 1000).toFixed(1)
    const tests = out.match(/Tests\s+(\d+ passed[^\n]*)/)
    console.log(`${code === 0 ? 'ok  ' : 'FAIL'}  ${name.padEnd(15)} ${secs.padStart(5)} s${tests ? `  ${tests[1].trim()}` : ''}`)
    for (const line of out.match(/^Saved lower: .*$/gm) ?? []) console.log(`      ${line}`)
    done({ name, code, out })
  })
})

const results = [...await Promise.all(counts.map(run)), ...await Promise.all(jobs.map(run))]
const failed = results.filter((r) => r.code !== 0)
for (const r of failed) {
  console.log(`\n── ${r.name} ──────────────────────────────`)
  mkdirSync(LOGS, { recursive: true })
  const log = resolve(LOGS, `${r.name.replace(/\W+/g, '-')}.log`)
  writeFileSync(log, r.out)
  console.log(`${whatFailed(r.out).join('\n')}\n(the whole of it: ${log})${r.name === 'tests' ? '\n(only here, and not when the file runs alone? OWN_PROCESS=1 npx vitest run gives each file a program of its own)' : ''}`)
}
console.log(`\n${failed.length ? `${failed.length} failed` : 'all passed'} in ${((Date.now() - started) / 1000).toFixed(1)} s`)
// Only when the same commits still stand here: a run that saved a lower number, or a file changed meanwhile, is another state.
if (!failed.length && here && whatStandsHere(REPOSITORIES) === here) rememberPass(here, FRONTEND)
process.exitCode = failed.length ? 1 : 0
