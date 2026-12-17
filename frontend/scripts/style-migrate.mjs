#!/usr/bin/env node
// Moves class strings onto the named styles where the swap keeps the look
// (docs/contracts/UI-STYLES.md). Only rewrites what is equal in the default
// theme:
//  - a pixel font size that has a name (text-[13px] -> text-body);
//  - a fixed grey or status colour that comes as a light/dark pair inside one
//    class string (`text-zinc-500 dark:text-zinc-400` -> `text-muted-foreground`).
// A lone grey (no dark partner) is left alone: its dark look would change, so
// it needs a person's eye.
//
//   node scripts/style-migrate.mjs            # dry run over src/, prints counts
//   node scripts/style-migrate.mjs --write    # rewrite the files
//   node scripts/style-migrate.mjs --write <dir>   # another tree (the private repo)

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const WRITE = args.includes('--write')
const ROOT_ARG = args.find(arg => !arg.startsWith('--'))
const ROOT = resolve(ROOT_ARG ?? join(HERE, '..', 'src'))
// The private folders are their own repositories: run on them by passing their path.
const PRIVATE = /(^|\/)personal_extension\/(thinkingspace-personal|my-tabs)\//

// Colour on purpose: tag and chip palettes, charts (UI-STYLES.md "Exceptions").
const SKIP_FILES = /(^|\/)(tagBlock|chipColorBlock)\.ts$|[Cc]hart[^/]*\.(t|j)sx?$|\.test\.|(^|\/)vendor\//

const PIXEL_SIZES = { 10: 'micro', 11: 'caption', 12: 'label', 13: 'body', 15: 'title', 20: 'heading' }

// [utility, light colour, dark colour, named class]
const PAIRS = [
  ['text', 'zinc-900', 'zinc-100', 'text-foreground'],
  ['text', 'zinc-900', 'zinc-50', 'text-foreground'],
  ['text', 'zinc-500', 'zinc-400', 'text-muted-foreground'],
  ['text', 'gray-500', 'gray-400', 'text-muted-foreground'],
  ['border', 'zinc-200', 'zinc-800', 'border-border'],
  ['divide', 'zinc-200', 'zinc-800', 'divide-border'],
  ['bg', 'zinc-100', 'zinc-800', 'bg-muted'],
  ['bg', 'white', 'zinc-900', 'bg-card'],
  ['text', 'red-600', 'red-400', 'text-destructive'],
  ['text', 'emerald-700', 'emerald-400', 'text-success'],
  ['text', 'amber-700', 'amber-400', 'text-warning'],
]

// [light shadow, its dark partner (null: the same in both), named class]
const SHADOWS = [
  ['shadow-[0_6px_24px_-8px_rgba(0,0,0,0.18)]', null, 'shadow-float'],
  ['shadow-[0_0_0_0.5px_rgba(0,0,0,0.09)]', 'shadow-[0_0_0_0.5px_rgba(255,255,255,0.1)]', 'shadow-hairline'],
  ['shadow-[6px_0_10px_-8px_rgba(0,0,0,0.18)]', 'shadow-[6px_0_10px_-8px_rgba(0,0,0,0.6)]', 'shadow-edge'],
]

const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (/\.(tsx?|jsx?)$/.test(name)) out.push(path)
  }
  return out
}

/** Rewrites one class string; returns [text, changes]. */
function migrateClasses(text) {
  let changes = 0
  let tokens = text.split(/(\s+)/)
  // Pixel sizes, with any variant prefix and the important mark.
  tokens = tokens.map(token => token.replace(/^((?:[\w-]+:)*!?)text-\[(\d+)px\]$/, (whole, prefix, px) => {
    const name = PIXEL_SIZES[px]
    if (!name) return whole
    changes += 1
    return `${prefix}text-${name}`
  }))
  // Light/dark pairs: `V:util-light[/a]` with `dark:V:util-dark[/a]` (or `V:dark:`).
  for (const [util, light, dark, named] of PAIRS) {
    const lightRe = new RegExp(`^((?:[\\w-]+:)*)${util}-${light}(/\\d+)?$`)
    for (let index = 0; index < tokens.length; index += 1) {
      const match = tokens[index].match(lightRe)
      if (!match || /(^|:)dark:/.test(match[1])) continue
      const [, variants, alpha = ''] = match
      const partners = [`dark:${variants}${util}-${dark}${alpha}`, `${variants}dark:${util}-${dark}${alpha}`]
      const partnerIndex = tokens.findIndex(token => partners.includes(token))
      if (partnerIndex === -1) continue
      tokens[index] = `${variants}${named}${alpha}`
      tokens[partnerIndex] = ''
      changes += 1
    }
  }
  for (const [light, dark, named] of SHADOWS) {
    const lightRe = new RegExp(`^((?:[\\w/-]+:)*)${escapeRe(light)}$`)
    for (let index = 0; index < tokens.length; index += 1) {
      const match = tokens[index].match(lightRe)
      if (!match || /(^|:)dark:/.test(match[1])) continue
      const variants = match[1]
      if (dark) {
        const partners = [`dark:${variants}${dark}`, `${variants}dark:${dark}`]
        const partnerIndex = tokens.findIndex(token => partners.includes(token))
        if (partnerIndex === -1) continue
        tokens[partnerIndex] = ''
      }
      tokens[index] = `${variants}${named}`
      changes += 1
    }
  }
  if (!changes) return [text, 0]
  const lead = text.match(/^\s*/)[0]
  const trail = text.match(/\s*$/)[0]
  const inner = tokens.join('').replace(/[ \t]{2,}/g, ' ').trim()
  return [`${lead}${inner}${inner ? trail : ''}`, changes]
}

let total = 0
const perFile = []
for (const file of walk(ROOT)) {
  const rel = relative(ROOT, file)
  if (SKIP_FILES.test(rel)) continue
  if (!ROOT_ARG && PRIVATE.test(rel)) continue
  const source = readFileSync(file, 'utf8')
  let fileChanges = 0
  // Every single-line string literal that looks like a class list.
  const next = source.replace(/(['"`])((?:(?!\1)[^\\\n$]|\\.)*?)\1/g, (whole, quote, body) => {
    if (!/(text|bg|border|divide|shadow)-/.test(body)) return whole
    const [migrated, changes] = migrateClasses(body)
    fileChanges += changes
    return changes ? `${quote}${migrated}${quote}` : whole
  })
  if (fileChanges === 0) continue
  total += fileChanges
  perFile.push([fileChanges, rel])
  if (WRITE) writeFileSync(file, next)
}

perFile.sort((a, b) => b[0] - a[0])
for (const [count, rel] of perFile.slice(0, 20)) console.log(String(count).padStart(5), rel)
console.log(`${WRITE ? 'Rewrote' : 'Would rewrite'} ${total} classes in ${perFile.length} files.`)
