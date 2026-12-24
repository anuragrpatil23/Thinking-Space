// Counts styling that bypasses the app's named styles, file by file.
//
// The app has named colours, sizes and shadows (variables in styles/base.css, read
// through tailwind.config.js), but most screens were styled one value at a
// time: a fixed grey here, a 12.5px there. That is why screens feel slightly
// unrelated, and why a theme only reaches part of the app.
//
// tests/styleDrift.test.ts compares these counts with
// tests/styleDriftBaseline.json: a count may fall, never rise, and a new file
// starts at zero. Contract: docs/contracts/UI-STYLES.md.
//
//   node scripts/style-drift.mjs           totals, and the files with most
//   node scripts/style-drift.mjs --check   save the counts that fell (npm run check; the test fails when one rose)
//   node scripts/style-drift.mjs --write   save today's counts as the baseline
//                                          (npm run style:tighten)

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { saveLowered } from './lower-baseline.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const SRC = join(HERE, '../src')
export const BASELINE = join(HERE, '../tests/styleDriftBaseline.json')

// Separate repositories most checkouts do not have (see privateFolderSeam.test.ts).
const ABSENT = ['personal_extension/thinkingspace-personal', 'personal_extension/my-tabs']
const SKIP = ['vendor']
/** The piece itself may draw one. */
const LABEL_PIECE = 'ChipBadgeBlock.tsx'

const UTILITY = String.raw`(?:text|bg|border(?:-[trblxyse])?|ring(?:-offset)?|divide|fill|stroke|outline|placeholder|from|via|to|shadow|decoration|caret)`

/** What each kind is, and what to use instead. */
export const KINDS = {
  grey: {
    pattern: new RegExp(String.raw`\b${UTILITY}-(?:zinc|gray|slate|neutral|stone)-\d{2,3}\b`, 'g'),
    instead: 'foreground, muted-foreground, muted, card, sheet, ground, band, raised, ink, border',
  },
  statusColour: {
    pattern: new RegExp(String.raw`\b${UTILITY}-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b`, 'g'),
    instead: 'text-link, info, success, warning, destructive, or a category tone-violet / tone-teal / …; -vivid for dots, rings and soft fills, -solid under white text, -strong on a pale fill',
  },
  pixelFontSize: {
    pattern: /\btext-\[\d+(?:\.\d+)?px\]/g,
    instead: 'text-micro, caption, label, body, reading, title, lead, section, heading, page, display, hero',
  },
  secondSizeName: {
    pattern: /(?<![\w.-])text-(?:xs|sm|base|mini|nano)(?=[\s'"`])/g,
    instead: 'text-label (xs), text-reading (sm), text-lead (base), text-micro (mini, nano); with leading-4, 5 or 6 where the line height matters',
  },
  hex: {
    pattern: /-\[#[0-9a-fA-F]{3,8}\]/g,
    instead: 'a named colour; a real exception goes in a variable in styles/base.css',
  },
  oneOffShadow: {
    pattern: /\bshadow-\[[^\]\s'"`]+\]/g,
    instead: 'shadow-hairline, edge, lift, float, menu, modal (or shadow-sm / md / lg)',
  },
  capitals: {
    pattern: /(?<![\w:-])uppercase(?=[\s'"`])/g,
    instead: 'a label in sentence case: text-label font-medium text-muted-foreground, or WorkspaceSectionLabelBlock for a section',
  },
  handMadeButton: {
    count: handMadeButtons,
    instead: 'Button, or IconButtonBlock when it is only an icon (docs/contracts/UI-STYLES.md, "Buttons")',
  },
  handMadeLabel: {
    count: handMadeLabels,
    instead: 'ChipBadgeBlock with a tone, or plain text: a count or a small grey word is not a label (docs/contracts/UI-STYLES.md, "Labels and chips")',
  },
}

/** The words of every `<name …>` tag in a file, to the `>` that ends it (not one inside braces or quotes). */
function openingTags(text, name) {
  return [...text.matchAll(new RegExp(`<${name}(?=[\\s>])`, 'g'))].map(({ index }) => {
    let depth = 0
    let quote = ''
    for (let at = index; at < text.length; at += 1) {
      const c = text[at]
      if (quote) { if (c === quote) quote = '' } else if (`"'\``.includes(c)) quote = c
      else if (c === '{') depth += 1
      else if (c === '}') depth -= 1
      else if (c === '>' && depth === 0) return text.slice(index, at)
    }
    return text.slice(index)
  })
}

/**
 * How many `<button>`s are drawn as a button by hand: rounded, with a fill, an edge or padding of
 * their own. A row, a tile, a tab, a menu item, a switch and a chip that takes the chip's class are
 * something else that is pressed, and do not count.
 */
export function handMadeButtons(source) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<!:)\/\/.*$/gm, '')
  // Classes kept in a constant of the same file count as if they stood in the tag.
  const kept = new Map([...text.matchAll(/\bconst (\w+)\s*=\s*(?:cn\()?\s*(['"`])([^'"`]*)\2/g)].map(([, name, , classes]) => [name, classes]))
  return openingTags(text, 'button').map(tag => tag + [...tag.matchAll(/\b[A-Za-z_]\w+\b/g)].map(([word]) => ` ${kept.get(word) ?? ''}`).join('')).filter((tag) => {
    if (/\brole=/.test(tag)) return false
    if (/\b(?:w-full|text-left|flex-1|justify-between|absolute inset-0)\b/.test(tag)) return false
    return /\brounded(?:-|\b)/.test(tag) && /(?<![\w-])(?:bg-|border\b|p-|px-|py-|h-\d|size-\d)/.test(tag)
  }).length
}

/**
 * How many `<span>`s are drawn as a label by hand: a corner, room at the sides, a fill or an edge, and
 * small words. A number in a circle (`justify-center`) is something else, and so is what can be pressed.
 */
export function handMadeLabels(source) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '')
  return openingTags(text, 'span').filter(tag => /(?<![\w-])rounded(?![\w])/.test(tag)
    && /(?<![\w-])px-/.test(tag)
    && /(?<![\w-])(?:bg-|border(?![\w])|ring-)|Tone|TONE|Class/.test(tag)
    && /(?<![\w-])text-(?:nano|micro|caption|label|xs|\[)/.test(tag)
    && !/\b(?:justify-center|role=|onClick)/.test(tag)).length
}

const COLOUR_KINDS = ['grey', 'statusColour', 'hex']

/**
 * A palette file: many colours on purpose, so its colours are not drift. It
 * must be plain data (.ts, so no screen can claim this), say so on its first
 * line, and be named in docs/contracts/UI-STYLES.md (styleDrift.test.ts checks).
 * Its font sizes and shadows still count.
 */
export function isPaletteFile(file, text) {
  return file.endsWith('.ts') && text.startsWith('// style-drift: palette')
}

/** Every palette file under `root`, as paths from it. */
export function paletteFiles(root = SRC) {
  return sourceFiles(root, root).filter(file => isPaletteFile(file, readFileSync(file, 'utf-8'))).map(file => relative(root, file).split('\\').join('/'))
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
    const palette = isPaletteFile(file, text)
    for (const [kind, { pattern, count }] of Object.entries(KINDS)) {
      if (palette && COLOUR_KINDS.includes(kind)) continue
      // Nothing is drawn in services: a size there is another website's class name being read.
      if (kind === 'secondSizeName' && file.includes('/services/')) continue
      if (kind === 'handMadeLabel' && file.endsWith(LABEL_PIECE)) continue
      const found = count ? count(text) : text.match(pattern)?.length ?? 0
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
  if (process.argv.includes('--check')) {
    saveLowered(baseline, counts)
    process.exit(0)
  }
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
