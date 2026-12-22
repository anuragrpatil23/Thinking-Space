// Where engines are found, and the three things each must say about itself in plain
// strings. Read by scripts/bundle-engines.mjs (the build) and `npm run tabs:check`.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const FRONTEND = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const ENGINE_ID = /^[a-z0-9][a-z0-9-]{0,39}$/

// `asks`: off until the person says yes. The private folder's own engines were put there by
// whoever builds this copy, as the rest of that folder was, so they run without the question.
const ROOTS = [
  { dir: 'src/personal_extension/my-tabs', asks: true },
  { dir: 'src/personal_extension/thinkingspace-personal/tabs', asks: true },
  { dir: 'src/personal_extension/thinkingspace-personal/engines', asks: false },
]

/** `{ label, does, why }` from an engine.ts's text; null for one that is missing or not a plain string. */
export function readEngineMeta(text) {
  const read = (key) => {
    const found = new RegExp(`^\\s*${key}:\\s*(?:'((?:[^'\\\\\\n]|\\\\.)*)'|"((?:[^"\\\\\\n]|\\\\.)*)")\\s*,`, 'm').exec(text)
    return (found?.[1] ?? found?.[2] ?? '').replace(/\\(.)/g, '$1').trim() || null
  }
  return { label: read('label'), does: read('does'), why: read('why') }
}

/** Every engine this copy has: `{ id, asks, file, label, does, why }`. */
export function findEngines(base = FRONTEND) {
  const found = []
  for (const { dir, asks } of ROOTS) {
    if (!existsSync(join(base, dir))) continue
    for (const id of readdirSync(join(base, dir)).sort()) {
      const file = join(base, dir, id, 'engine.ts')
      if (existsSync(file)) found.push({ id, asks, file, ...readEngineMeta(readFileSync(file, 'utf-8')) })
    }
  }
  return found
}
