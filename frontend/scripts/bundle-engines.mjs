#!/usr/bin/env node
// Puts each engine (docs/personal-tabs/ENGINES.md) into the app as one file, with an index
// of them: electron/build/engines/. Every way of building the desktop app runs this after
// `compile-electron.mjs`. The folder is emptied first, so an engine that is gone from the source is gone
// from the app, and a copy with no engines ships none.
//
// `--out <dir>` writes somewhere else (the check and the tests use it).

import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { ENGINE_ID, findEngines, FRONTEND } from './engines.mjs'

export async function bundleEngines({ base = FRONTEND, out = join(FRONTEND, 'electron/build/engines') } = {}) {
  const engines = findEngines(base)
  const problems = []
  const seen = new Set()
  for (const { id, label, does, why } of engines) {
    if (!ENGINE_ID.test(id)) problems.push(`"${id}" is not a valid engine id`)
    if (seen.has(id)) problems.push(`two engines are called "${id}"`)
    if (!label || !does || !why) problems.push(`"${id}" does not say its label, does and why as plain strings (npm run tabs:check says more)`)
    seen.add(id)
  }
  if (problems.length > 0) throw new Error(`Engines: ${problems.join('; ')}`)

  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  await Promise.all(engines.map(({ id, file }) => build({
    entryPoints: [file],
    outfile: join(out, `${id}.cjs`),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron'],
    alias: { '@': join(FRONTEND, 'src') },
    logLevel: 'warning',
  })))
  writeFileSync(join(out, 'engines.json'), JSON.stringify(engines.map(({ id, label, does, why, asks }) => ({ id, label, does, why, asks })), null, 2))
  return engines.map(({ id }) => id)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--out')
  const ids = await bundleEngines(at > 0 ? { out: resolve(process.argv[at + 1]) } : {})
  console.log(ids.length ? `engines: ${ids.join(', ')}` : 'engines: none')
}
