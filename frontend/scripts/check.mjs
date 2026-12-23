#!/usr/bin/env node
// `npm run check`: every check a change must pass, run side by side instead of one after another.
// The same checks as before (types for the app and the tests, the Electron types, lint, the personal
// tab rules, every test), with the tests split in four parts. Each one's output is kept and shown
// only if it fails, so a green run is a few lines and a red one shows exactly what broke.

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cpus } from 'node:os'
import { resolve } from 'node:path'

const FRONTEND = resolve(new URL('..', import.meta.url).pathname)
const PRIVATE = 'src/personal_extension/thinkingspace-personal'
const SHARDS = Math.max(2, Math.min(4, Math.floor(cpus().length / 3)))

// npm, npx and vitest set a title of their own; quiet-process-title.mjs says why they may not here.
const NODE_OPTIONS = [process.env.NODE_OPTIONS, `--import=${new URL('./quiet-process-title.mjs', import.meta.url).href}`].filter(Boolean).join(' ')

const jobs = [
  ['types', 'npx', ['tsc', '--noEmit', '-p', 'tsconfig.tests.json']],
  ['electron types', 'npx', ['tsc', '--noEmit'], { cwd: resolve(FRONTEND, 'electron') }],
  ['lint', 'npx', ['eslint', '.', '--quiet', '--pass-on-unpruned-suppressions', '--cache', '--cache-strategy', 'content', '--cache-location', '.cache/eslint/']],
  ['personal tabs', 'node', ['scripts/personal-tabs-check.mjs']],
  ['engines', 'node', ['scripts/bundle-engines.mjs', '--out', '.cache/engines']],
  ...Array.from({ length: SHARDS }, (_, i) => [`tests ${i + 1}/${SHARDS}`, 'npx', ['vitest', 'run', `--shard=${i + 1}/${SHARDS}`]]),
]
// The private folder keeps its own style baseline (most checkouts do not have it).
if (existsSync(resolve(FRONTEND, PRIVATE, 'tests/styleDriftBaseline.json'))) {
  jobs.push(['private style', 'node', ['scripts/style-drift.mjs', '--root', PRIVATE, '--baseline', `${PRIVATE}/tests/styleDriftBaseline.json`]])
}

// … and its own list of files over the size limit.
if (existsSync(resolve(FRONTEND, PRIVATE, 'tests/fileSizeBaseline.json'))) {
  jobs.push(['private sizes', 'node', ['scripts/file-size.mjs', '--root', PRIVATE, '--baseline', `${PRIVATE}/tests/fileSizeBaseline.json`, '--check']])
}

// … and its count of imports past the kit.
if (existsSync(resolve(FRONTEND, PRIVATE, 'tests/kitPastBaseline.json'))) {
  jobs.push(['past the kit', 'node', ['scripts/kit-past.mjs', '--root', PRIVATE, '--baseline', `${PRIVATE}/tests/kitPastBaseline.json`, '--check']])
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
    done({ name, code, out })
  })
})

const results = await Promise.all(jobs.map(run))
const failed = results.filter((r) => r.code !== 0)
for (const r of failed) {
  console.log(`\n── ${r.name} ──────────────────────────────`)
  const lines = r.out.trim().split('\n')
  console.log(lines.slice(-60).join('\n'))
}
console.log(`\n${failed.length ? `${failed.length} failed` : 'all passed'} in ${((Date.now() - started) / 1000).toFixed(1)} s`)
process.exitCode = failed.length ? 1 : 0
