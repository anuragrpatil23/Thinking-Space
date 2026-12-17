// Counts styling that bypasses the app's named styles, file by file.
//
// The app has named colours, sizes and shadows (index.css variables, read
// through tailwind.config.js), but most screens were styled one value at a
// time: a fixed grey here, a 12.5px there. That is why screens feel slightly
// unrelated, and why a theme only reaches part of the app.
//
// tests/styleDrift.test.ts compares these counts with
// tests/styleDriftBaseline.json: a count may fall, never rise, and a new file
// starts at zero. Contract: docs/contracts/UI-STYLES.md.
//
//   node scripts/style-drift.mjs           totals, and the files with most
//   node scripts/style-drift.mjs --write   save today's counts as the baseline
//                                          (npm run style:tighten)

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const SRC = join(HERE, '../src')
export const BASELINE = join(HERE, '../tests/styleDriftBaseline.json')

// Separate repositories most checkouts do not have (see privateFolderSeam.test.ts).
const ABSENT = ['personal_extension/thinkingspace-personal', 'personal_extension/my-tabs']
const SKIP = ['vendor']

const UTILITY = String.raw`(?:text|bg|border(?:-[trblxyse])?|ring(?:-offset)?|divide|fill|stroke|outline|placeholder|from|via|to|shadow|decoration|caret)`

/** What each kind is, and what to use instead. */
export const KINDS = {
  grey: {
    pattern: new RegExp(String.raw`\b${UTILITY}-(?:zinc|gray|slate|neutral|stone)-\d{2,3}\b`, 'g'),
    instead: 'foreground, muted-foreground, muted, card, accent, border',
  },
  statusColour: {
    pattern: new RegExp(String.raw`\b${UTILITY}-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b`, 'g'),
    instead: 'destructive, success, warning, primary (with /10 or /30 for soft backgrounds and borders)',
  },
  pixelFontSize: {
    pattern: /\btext-\[\d+(?:\.\d+)?px\]/g,
    instead: 'text-micro, text-caption, text-label, text-body, text-title, text-heading',
  },
  hex: {
    pattern: /-\[#[0-9a-fA-F]{3,8}\]/g,
    instead: 'a named colour; a real exception goes in a variable in index.css',
  },
  oneOffShadow: {
    pattern: /\bshadow-\[[^\]\s'"`]+\]/g,
    instead: 'shadow-hairline, shadow-edge, shadow-float, shadow-modal (or shadow-sm / md / lg)',
  },
}

function sourceFiles(dir, root) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const rel = relative(root, full)
    if (ABSENT.some(folder => rel === folder || rel.startsWith(`${folder}/`))) continue
    if (SKIP.includes(rel)) continue
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full, root))
    else if (/\.(ts|tsx)$/.test(name) && !/\.(test|spec)\.tsx?$/.test(name)) out.push(full)
  }
  return out
}

/**
 * `{ 'path/from/root.tsx': { grey: 3, pixelFontSize: 1 } }`, files with nothing left out.
 * `root` is src/ by default; the private repository passes its own folder.
 */
export function countStyleDrift(root = SRC) {
  const counts = {}
  for (const file of sourceFiles(root, root).sort()) {
    const text = readFileSync(file, 'utf-8')
    const entry = {}
    for (const [kind, { pattern }] of Object.entries(KINDS)) {
      const found = text.match(pattern)?.length ?? 0
      if (found) entry[kind] = found
    }
    if (Object.keys(entry).length) counts[relative(root, file).split('\\').join('/')] = entry
  }
  return counts
}

export function totals(counts) {
  const sum = Object.fromEntries(Object.keys(KINDS).map(kind => [kind, 0]))
  for (const entry of Object.values(counts)) for (const [kind, n] of Object.entries(entry)) sum[kind] += n
  return sum
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // `--root <folder> --baseline <file>` for another tree (the private repository).
  const option = (name) => {
    const index = process.argv.indexOf(name)
    return index === -1 ? undefined : process.argv[index + 1]
  }
  const root = option('--root') ?? SRC
  const baseline = option('--baseline') ?? BASELINE
  const counts = countStyleDrift(root)
  if (process.argv.includes('--write')) {
    writeFileSync(baseline, `${JSON.stringify(counts, null, 1)}\n`)
    console.log(`Baseline saved: ${Object.keys(counts).length} files.`)
  }
  console.log(totals(counts))
  const worst = Object.entries(counts)
    .map(([file, entry]) => [file, Object.values(entry).reduce((a, b) => a + b, 0)])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
  for (const [file, n] of worst) console.log(String(n).padStart(5), file)
}
