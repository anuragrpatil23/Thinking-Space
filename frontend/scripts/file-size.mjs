// Counts the lines of the app's source files, so that large ones cannot grow.
//
// A file too long to read in one go is slow to change: whoever edits it, a person
// or an agent, works from a part of it. Files already over the limit may shrink,
// not grow; no other file may pass it.
//
// tests/fileSize.test.ts compares these counts with tests/fileSizeBaseline.json.
// Contract: docs/contracts/CODE-ARCHITECTURE.md, "File Size".
//
//   node scripts/file-size.mjs           the files over the limit, longest first
//   node scripts/file-size.mjs --write   save today's counts as the baseline
//                                        (npm run size:tighten)
//
// The private repository keeps its own baseline, as it does for style drift:
//   … --root <folder> --baseline <file> [--check | --write]

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const FRONTEND = join(HERE, '..')
export const BASELINE = join(HERE, '../tests/fileSizeBaseline.json')
export const LIMIT = 1000

const ROOTS = ['src', 'electron/src']
// Separate repositories most checkouts do not have (see privateFolderSeam.test.ts),
// and code copied in from elsewhere.
const SKIP = ['src/personal_extension/thinkingspace-personal', 'src/personal_extension/my-tabs', 'src/vendor']

/** Lines as `wc -l` counts them, plus a last line without a line break. */
export function countLines(text) {
  if (text === '') return 0
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
}

/** `{ 'src/App.tsx': 3474 }`: every source file over the limit, paths from `base` (frontend/ by default). */
export function countLongFiles(base = FRONTEND, limit = LIMIT, roots = ROOTS) {
  const counts = {}
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = join(dir, entry.name)
      const path = relative(base, full).split('\\').join('/')
      if (SKIP.includes(path) || entry.name === 'node_modules' || entry.name === '.git') continue
      if (entry.isDirectory()) visit(full)
      else if (/\.(ts|tsx|css)$/.test(entry.name)) {
        const lines = countLines(readFileSync(full, 'utf-8'))
        if (lines > limit) counts[path] = lines
      }
    }
  }
  for (const root of roots) if (existsSync(join(base, root))) visit(join(base, root))
  return counts
}

/** What is wrong, one plain sentence per file. */
export function compareFileSizes(current, baseline, limit = LIMIT) {
  const grew = []
  const shrank = []
  for (const path of [...new Set([...Object.keys(current), ...Object.keys(baseline)])].sort()) {
    const now = current[path]
    const before = baseline[path]
    if (before === undefined) grew.push(`${path} has ${now} lines; the limit is ${limit}. Split it.`)
    else if (now === undefined) shrank.push(`${path} is no longer over ${limit} lines (it had ${before}).`)
    else if (now > before) grew.push(`${path} has ${now} lines and may have ${before}. Move ${now - before} or more out of it.`)
    else if (now < before) shrank.push(`${path} has ${now} lines, down from ${before}.`)
  }
  return { grew, shrank }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const option = (name) => { const at = process.argv.indexOf(name); return at < 0 ? null : process.argv[at + 1] }
  const root = option('--root')
  const baseline = option('--baseline') ?? BASELINE
  const counts = root ? countLongFiles(resolve(root), LIMIT, ['.']) : countLongFiles()
  if (process.argv.includes('--write')) {
    // Only ever tighter: a file that grew, or a new long one, has to be split.
    const before = existsSync(baseline) ? JSON.parse(readFileSync(baseline, 'utf-8')) : null
    const { grew } = before ? compareFileSizes(counts, before) : { grew: [] }
    if (grew.length > 0) {
      console.error(`Not saved. These files must get shorter first:\n  ${grew.join('\n  ')}`)
      process.exit(1)
    }
    writeFileSync(baseline, `${JSON.stringify(counts, null, 1)}\n`)
    console.log(`Saved ${Object.keys(counts).length} files over ${LIMIT} lines.`)
  } else if (process.argv.includes('--check')) {
    const { grew, shrank } = compareFileSizes(counts, JSON.parse(readFileSync(baseline, 'utf-8')))
    if (grew.length > 0) console.error(`Too long:\n  ${grew.join('\n  ')}\nMove a part with one job into its own file (docs/contracts/CODE-ARCHITECTURE.md, "File Size"). Do not raise the number.`)
    if (shrank.length > 0) console.error(`Shorter than before. Good: save it with --write and commit ${baseline}.\n  ${shrank.join('\n  ')}`)
    process.exitCode = grew.length + shrank.length > 0 ? 1 : 0
  } else {
    for (const [path, lines] of Object.entries(counts).sort((a, b) => b[1] - a[1])) console.log(`${String(lines).padStart(6)}  ${path}`)
    console.log(`${Object.keys(counts).length} files over ${LIMIT} lines`)
  }
}
