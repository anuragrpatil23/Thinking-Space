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
//   add --judged or --tones for the passes whose names were picked by eye

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const WRITE = args.includes('--write')
// --judged adds the second pass: names chosen by eye for what has no exact
// twin (a lone grey, a status colour, a half-pixel size). It can move dark mode
// or a theme a little; the table below is the choice, made once for every screen.
const JUDGED = args.includes('--judged')
// --tones is the third pass (2026-12-17): what the second left on purpose now
// has a name. Links, status dots, category hues, always-dark surfaces, white
// sheets, the Mac greys and the odd sizes; tonesPass below holds the table.
const TONES = args.includes('--tones')
const ROOT_ARG = args.find(arg => !arg.startsWith('--'))
const ROOT = resolve(ROOT_ARG ?? join(HERE, '..', 'src'))
// The private folders are their own repositories: run on them by passing their path.
const PRIVATE = /(^|\/)personal_extension\/(thinkingspace-personal|my-tabs)\//

// Colour on purpose: tag and chip palettes, charts (UI-STYLES.md, "Palette files").
const SKIP_FILES = TONES
  ? /(^|\/)(tagBlock|chipColorBlock|boardPaletteBlock)\.ts$|\.test\.|(^|\/)vendor\//
  : /(^|\/)(tagBlock|chipColorBlock)\.ts$|[Cc]hart[^/]*\.(t|j)sx?$|\.test\.|(^|\/)vendor\//
// `--skip=<regex>`: files to leave alone this run (someone else is in them).
const SKIP_ARG = args.find(arg => arg.startsWith('--skip='))
const SKIP_EXTRA = SKIP_ARG ? new RegExp(SKIP_ARG.slice('--skip='.length)) : null

const PIXEL_SIZES = {
  7: 'mini', 9: 'nano', 10: 'micro', 11: 'caption', 12: 'label', 13: 'body', 14: 'reading', 15: 'title',
  16: 'lead', 17: 'section', 20: 'heading', 24: 'page', 26: 'display', 40: 'hero',
}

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

const PAIRS_JUDGED = [
  ['bg', 'zinc-900', 'white', 'bg-foreground'],
  ['bg', 'zinc-900', 'zinc-100', 'bg-foreground'],
  ['bg', 'zinc-900', 'zinc-50', 'bg-foreground'],
  ['text', 'white', 'zinc-900', 'text-background'],
]

const HALF_PIXEL_SIZES = {
  '7.5': 'mini', '8.5': 'nano', '9.5': 'micro', '10.5': 'micro', '11.5': 'caption', '12.5': 'body',
  '13.5': 'reading', '14.5': 'title', '15.5': 'title', '16.5': 'lead', '17.5': 'section',
}
// --tones only: whole sizes with no step of their own, to the nearest one.
const NEAREST_SIZES = { 8: 'nano', 18: 'section', 19: 'heading', 21: 'heading', 22: 'heading', 28: 'display', 30: '3xl', 32: '3xl', 34: '4xl', 38: 'hero', 44: 'hero' }

const GREYS = 'zinc|gray|slate|neutral|stone'
/** The judged name for a lone `util-family-shade`, or null to leave it. */
function judgedName(util, family, shade) {
  const grey = new RegExp(`^(${GREYS})$`).test(family)
  if (grey && util === 'text') {
    if (shade === 400) return 'text-muted-foreground/70'
    if (shade === 500 || shade === 600) return 'text-muted-foreground'
    if (shade === 700) return 'text-foreground/80'
    if (shade === 800) return 'text-foreground/90'
    if (shade === 900 || shade === 950) return 'text-foreground'
  }
  if (grey && util === 'bg') {
    if (shade === 50) return 'bg-muted/50'
    if (shade === 100) return 'bg-muted'
    if (shade === 200) return 'bg-border'
  }
  if (grey && (util === 'border' || util === 'divide') && shade >= 100 && shade <= 300) return `${util}-border`
  const status = { emerald: 'success', green: 'success', amber: 'warning', red: 'destructive', rose: 'destructive' }[family]
  if (!status) return null
  if (util === 'text') {
    if (status === 'success' && shade >= 600 && shade <= 700) return 'text-success'
    if (status === 'warning' && shade >= 600 && shade <= 800) return 'text-warning'
    if (status === 'destructive' && shade >= 500 && shade <= 700) return 'text-destructive'
    return null
  }
  // A pale box (red-50, amber-100) and its line (red-200): the soft tone of the name.
  if (util === 'bg' && shade <= 100) return `bg-${status}/10`
  if (util === 'border' && shade === 200) return `border-${status}/30`
  // Soft fills and lines only (they come with an alpha); a solid dot keeps its colour.
  if ((util === 'bg' || util === 'border') && shade >= 400 && shade <= 600) return `${util}-${status}`
  return null
}

function judgedPass(tokens) {
  let changes = 0
  const tokenRe = new RegExp(`^((?:[\\w-]+:)*)(text|bg|border|divide)-([a-z]+)-(\\d{2,3})(/\\d+)?$`)
  for (let index = 0; index < tokens.length; index += 1) {
    const match = tokens[index].match(tokenRe)
    if (!match || /(^|:)dark:/.test(match[1])) continue
    const [, variants, util, family, shadeText, alpha = ''] = match
    const named = judgedName(util, family, Number(shadeText))
    if (!named) continue
    // A soft fill needs its alpha; without one it is a solid colour.
    if (!named.includes('/') && (util === 'bg' || util === 'border') && !/^(zinc|gray|slate|neutral|stone)$/.test(family) && !alpha) continue
    const base = named.includes('/') && alpha ? named.split('/')[0] : named
    tokens[index] = `${variants}${base}${alpha}`
    // Drop its own dark partner: same utility, same family kind.
    const kind = new RegExp(`^(${GREYS})$`).test(family) ? GREYS : family
    const partnerRe = new RegExp(`^(?:dark:${escapeRe(variants)}|${escapeRe(variants)}dark:)${util}-(?:${kind})-\\d{2,3}(/\\d+)?$`)
    const partnerIndex = tokens.findIndex(token => partnerRe.test(token))
    if (partnerIndex !== -1) tokens[partnerIndex] = ''
    changes += 1
  }
  return changes
}

// ── The tones pass ─────────────────────────────────────────────────────────
const STATUS_FAMILY = { emerald: 'success', green: 'success', amber: 'warning', yellow: 'warning', red: 'destructive' }
const TONE_FAMILY = {
  sky: 'info', blue: 'tone-blue', indigo: 'tone-indigo', violet: 'tone-violet', purple: 'tone-violet',
  fuchsia: 'tone-fuchsia', pink: 'tone-fuchsia', rose: 'tone-rose', orange: 'tone-orange',
  lime: 'tone-lime', teal: 'tone-teal', cyan: 'tone-cyan',
}
const DRIFT_COLOUR = new RegExp(`^(?:(?:${GREYS}|${Object.keys(STATUS_FAMILY).join('|')}|${Object.keys(TONE_FAMILY).join('|')})-\\d{2,3}|\\[#[0-9a-fA-F]{3,8}\\])$`)

// `name` or `name/NN`: what a hex value is called. Keyed by utility group.
const HEX_TEXT = {
  '3b6fb6': 'tone-blue', '1d5fd6': 'tone-blue', '2e6fb8': 'tone-blue', b4364a: 'tone-rose', c4373c: 'destructive',
  e5484d: 'destructive-vivid', '2e7d46': 'success', '2e7d32': 'success', '2f9e44': 'success', '1f7f6b': 'tone-teal',
  '9a5b06': 'warning', '8a5a10': 'warning', b07012: 'warning', '5b4bb7': 'tone-indigo', '5a3fc0': 'tone-indigo',
  '9a4a17': 'tone-orange', '7cb342': 'tone-lime', FF9E3D: 'tone-orange-vivid', '6B6B6B': 'black/60',
}
const HEX_FILL = {
  '3b6fb6': 'tone-blue', b4364a: 'tone-rose-solid', c2415d: 'tone-rose-solid', e8899a: 'tone-rose-vivid/60',
  '2e7d46': 'success-solid', '2f9e44': 'success-solid', d79a2b: 'warning-vivid', e5484d: 'destructive-vivid',
  '7c6bd6': 'tone-violet-vivid', FF9E3D: 'tone-orange-vivid',
  e1f5e6: 'success-vivid/15', ddf7da: 'success-vivid/15', fdf0d5: 'warning-vivid/15', fdf3d1: 'warning-vivid/15', fdf3dc: 'warning-vivid/15',
  fbe3e8: 'tone-rose-vivid/10', e3effc: 'tone-blue-vivid/15', ece9fb: 'tone-indigo-vivid/15', ebe8fb: 'tone-indigo-vivid/15',
  f9e1d0: 'tone-orange-vivid/20', dcf6f0: 'tone-teal-vivid/15',
  F5F5F7: 'ground', FAFAFB: 'band', EEEEF3: 'border/60', E5E5EC: 'border', F6F6F9: 'muted/70', F6F6F8: 'background',
  e8eaee: 'border/80', eeeff2: 'border/60', D9D9DE: 'border',
}
const HEX_LINE = {
  EFEFF2: 'border/60', F4F4F6: 'border/60', E5E5EA: 'border', E4E4E8: 'border',
  '3b6fb6': 'tone-blue', '5a3fc0': 'tone-indigo', d79a2b: 'warning-vivid', e5484d: 'destructive-vivid', FF9E3D: 'tone-orange-vivid', '1d5fd6': 'tone-blue',
  cfc8f5: 'tone-indigo-vivid/35', f0b98f: 'tone-orange-vivid/50', f2dc8f: 'warning-vivid/50', a8e6d8: 'tone-teal-vivid/40', a9e9a1: 'success-vivid/40',
  F5F5F7: 'ground',
}

/** Name for a grey shade: [name, its own alpha (1 = none)]. */
function toneGrey(util, shade, hover) {
  if (util === 'text' || util === 'fill' || util === 'caret' || util === 'placeholder') {
    if (shade <= 100) return ['ink-foreground', 1]
    if (shade === 200) return ['muted-foreground', 0.3]
    if (shade === 300) return ['muted-foreground', 0.45]
    if (shade === 400) return ['muted-foreground', 0.7]
    if (shade <= 600) return ['muted-foreground', 1]
    return ['foreground', shade === 700 ? 0.8 : shade === 800 ? 0.9 : 1]
  }
  if (util === 'bg' || util === 'from' || util === 'via' || util === 'to') {
    if (shade === 50) return ['band', 1]
    if (shade === 100) return ['muted', 1]
    if (shade === 200) return ['border', 1]
    if (shade === 300) return ['muted-foreground', hover ? 0.3 : 0.4]
    if (shade === 400) return ['muted-foreground', 0.7]
    if (shade === 500) return ['muted-foreground', 1]
    return ['foreground', shade === 600 ? 0.7 : shade === 700 ? 0.8 : 1]
  }
  // Lines: borders, rings, strokes, outlines, underlines.
  if (shade <= 200) return ['border', 1]
  if (shade === 300) return [util === 'stroke' ? 'border' : 'muted-foreground', util === 'stroke' ? 1 : 0.4]
  if (shade === 400) return ['muted-foreground', 0.7]
  if (shade <= 600) return ['muted-foreground', 1]
  return ['foreground', shade === 900 ? 1 : 0.9]
}

/** Name for a hue's shade: [name, its own alpha]. */
function toneHue(util, family, shade, alpha) {
  const name = STATUS_FAMILY[family] ?? TONE_FAMILY[family]
  if (util === 'text' || util === 'decoration') {
    if (shade >= 800) return [`${name}-strong`, 1]
    if (shade >= 600) return [name === 'info' ? 'link' : name, 1]
    return [`${name}-vivid`, 1]
  }
  if (shade === 50) return [`${name}-vivid`, 0.1]
  if (shade === 100) return [`${name}-vivid`, 0.15]
  if (shade === 200) return [`${name}-vivid`, 0.3]
  if (shade === 300) return [`${name}-vivid`, 0.5]
  if (shade === 400) return [`${name}-vivid`, 1]
  if (shade === 500 || alpha) return [`${name}-vivid`, 1]
  return [`${name}-solid`, 1]
}

/** Splits `dark:hover:!bg-x/10` at the last colon outside brackets. */
function splitToken(token) {
  let depth = 0
  let cut = 0
  for (let index = 0; index < token.length; index += 1) {
    if (token[index] === '[') depth += 1
    else if (token[index] === ']') depth -= 1
    else if (token[index] === ':' && depth === 0) cut = index + 1
  }
  const match = token.slice(cut).match(/^(!?)(text|bg|border(?:-[trblxyse])?|ring(?:-offset)?|divide|fill|stroke|outline|placeholder|from|via|to|decoration|caret)-(\[#[^\]]+\]|[a-z][a-z-]*(?:-\d{2,3})?)(?:\/(\d+|\[[\d.]+\]))?$/)
  if (!match) return null
  const variants = token.slice(0, cut)
  return { dark: /(^|:)dark:/.test(variants), variants: variants.replace(/(^|:)dark:/, '$1'), bang: match[1], util: match[2], colour: match[3], alpha: match[4] }
}

const alphaNumber = (text) => text === undefined ? 1 : text.startsWith('[') ? Number(text.slice(1, -1)) : Number(text) / 100
/** The alpha as written when the name brings none of its own; otherwise the product, to the nearest 5%. */
const alphaClass = (own, text) => {
  if (own === 1) return text === undefined ? '' : `/${text}`
  return `/${Math.max(5, Math.round(own * alphaNumber(text) * 20) * 5)}`
}

// White with a dark partner: which surface it is.
const WHITE_WITH = { 'zinc-950': 'sheet', 'zinc-900': 'card', 'zinc-700': 'raised', 'zinc-600': 'raised', 'zinc-800': 'raised' }

function tonesPass(tokens) {
  let changes = 0
  const parts = tokens.map(token => /\s/.test(token) || !token ? null : splitToken(token))
  const whiteText = parts.some(part => part && !part.dark && !part.variants && part.util === 'text' && part.colour === 'white')
  const same = (a, b) => a.variants === b.variants && a.util === b.util
  parts.forEach((part, index) => {
    if (!part || part.dark) return
    const partnerAt = parts.findIndex(other => other?.dark && same(part, other) && DRIFT_COLOUR.test(other.colour))
    const partner = partnerAt === -1 ? null : parts[partnerAt]
    let name = null
    let own = 1
    if (DRIFT_COLOUR.test(part.colour)) {
      const hex = part.colour.match(/^\[#(.+)\]$/)?.[1]
      if (hex) {
        const table = part.util === 'text' ? HEX_TEXT : part.util === 'bg' ? HEX_FILL : HEX_LINE
        if (!table[hex]) return
        const [base, alpha] = table[hex].split('/')
        name = base
        own = alpha ? Number(alpha) / 100 : 1
      } else {
        const [, family, shade] = part.colour.match(/^([a-z]+)-(\d+)$/)
        const grey = new RegExp(`^(${GREYS})$`).test(family)
        ;[name, own] = grey ? toneGrey(part.util, Number(shade), /hover/.test(part.variants)) : toneHue(part.util, family, Number(shade), part.alpha)
        // A dark fill with no dark partner stays dark in both modes.
        const darkAlways = grey && !partner && part.util === 'bg' && Number(shade) >= 700 && alphaNumber(part.alpha) >= 0.5
        if (darkAlways && (Number(shade) >= 900 || whiteText)) [name, own] = ['ink', Number(shade) === 700 ? 0.8 : 1]
        if (part.util === 'stroke' && Number(shade) === 300 && partner?.colour === 'zinc-600') [name, own] = ['muted-foreground', 0.4]
      }
    } else if (partner && part.colour === 'white') {
      if (part.util === 'bg' && partner.colour === 'zinc-50') name = 'white'
      else if (part.util === 'bg') name = WHITE_WITH[partner.colour]
      else if (partner.colour === 'zinc-900') name = part.util === 'text' ? 'background' : 'card'
      if (!name) return
    } else if (partner) {
      // Already named, with a leftover fixed partner for dark.
      name = part.colour === 'card' && partner.colour === 'zinc-950' ? 'sheet'
        : part.colour === 'background' && partner.colour === '[#2a2a2d]' ? 'glass' : part.colour
    } else return
    const value = `${part.variants}${part.bang}${part.util}-${name}${alphaClass(own, part.alpha)}`
    tokens[index] = value
    if (partner) { tokens[partnerAt] = ''; parts[partnerAt] = null }
    changes += 1
  })
  // Two shades can land on one name; a hover keeps a step of its own.
  if (changes) {
    const plain = new Set(tokens)
    tokens.forEach((token, index) => {
      const hover = token.match(/^((?:[\w-]+:)*hover:)(!?)((?:text|bg)-[\w-]+)$/)
      if (!hover || !plain.has(`${hover[2]}${hover[3]}`)) return
      const [, variants, bang, named] = hover
      if (/-solid$/.test(named)) tokens[index] = `${variants}${bang}${named}/90`
      else if (/^text-(link|info|tone-|success|warning|destructive)/.test(named)) {
        tokens[index] = `${variants}${bang}${named.replace('text-link', 'text-info').replace(/-(vivid|strong)$/, '')}-strong`
      }
    })
  }
  return changes
}

const SHADOWS_TONES = [
  ['shadow-[6px_0_10px_-8px_rgba(0,0,0,0.18)]', 'shadow-edge'], ['shadow-[6px_0_10px_-8px_rgba(0,0,0,0.6)]', ''],
  ['shadow-[0_0_0_0.5px_rgba(0,0,0,0.08)]', 'shadow-hairline'], ['shadow-[0_0_0_0.5px_rgba(0,0,0,0.09)]', 'shadow-hairline'],
  ['shadow-[0_0_0_0.5px_rgba(0,0,0,0.25),0_1px_3px_rgba(0,0,0,0.2)]', 'shadow-knob'],
  ['shadow-[0_0_0_0.5px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.08)]', 'shadow-lift'], ['shadow-[0_1px_2px_rgba(0,0,0,0.12)]', 'shadow-lift'],
  ['shadow-[0_1px_6px_rgba(0,0,0,0.20)]', 'shadow-page'], ['shadow-[0_1px_6px_rgba(0,0,0,0.6)]', ''],
  ['shadow-[inset_0_0_0_1px_rgba(0,0,0,0.14)]', 'shadow-swatch'], ['shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]', 'shadow-swatch'],
  ['shadow-[inset_0_2px_0_rgba(59,130,246,0.7)]', 'shadow-drop-before'], ['shadow-[inset_0_-2px_0_rgba(59,130,246,0.7)]', 'shadow-drop-after'],
  ['shadow-[inset_0_1px_0_rgba(0,0,0,0.06)]', 'shadow-inset-top'], ['shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]', ''],
  ['shadow-[inset_0_1px_0_rgba(0,0,0,0.06),inset_0_-1px_0_rgba(0,0,0,0.06)]', 'shadow-inset-both'],
  ['shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_-1px_0_rgba(255,255,255,0.06)]', ''],
  ['shadow-[0_0_0_0.5px_rgba(0,0,0,0.12),0_8px_24px_rgba(0,0,0,0.16)]', 'shadow-menu'],
  ['shadow-[0_0_0_0.5px_rgba(0,0,0,0.12),0_8px_24px_rgba(0,0,0,0.12)]', 'shadow-menu'],
  ['shadow-[0_0_0_0.5px_rgba(255,255,255,0.12),0_8px_24px_rgba(0,0,0,0.5)]', ''],
  ['shadow-[0_2px_10px_-4px_rgba(20,20,24,0.08)]', 'shadow-sm'],
  ['shadow-[inset_0_0_0_1px_rgba(245,158,11,0.45)]', 'ring-1 ring-inset ring-warning-vivid/45'],
  // Floating things: a menu or a bar is float, a dialog or a full sheet is modal.
  ...['0_6px_24px_-8px_rgba(0,0,0,0.18)', '0_8px_24px_-12px_rgba(0,0,0,0.25)', '0_10px_30px_-12px_rgba(0,0,0,0.3)', '0_6px_24px_-12px_rgba(24,24,27,0.25)',
    '0_6px_20px_-8px_rgba(20,20,24,0.12)', '0_8px_30px_rgba(0,0,0,0.08)', '0_4px_16px_rgba(0,0,0,0.08)',
    '0_8px_30px_rgba(13,148,136,0.10)', '0_8px_30px_rgba(79,70,229,0.10)', '0_12px_40px_rgba(0,0,0,0.12)', '0_8px_30px_rgba(20,20,24,0.16)'].map(value => [`shadow-[${value}]`, 'shadow-float']),
  ['shadow-[0_6px_24px_-8px_rgba(0,0,0,0.6)]', ''],
  ...['0_8px_40px_rgba(20,20,24,0.14)', '0_8px_40px_rgba(20,20,24,0.18)', '0_0_60px_-10px_rgba(0,0,0,0.4)', '0_12px_40px_-12px_rgba(0,0,0,0.35)',
    '0_12px_40px_-12px_rgba(0,0,0,0.45)', '0_24px_70px_-12px_rgba(0,0,0,0.45)'].map(value => [`shadow-[${value}]`, 'shadow-modal']),
]

/** Runs the tones pass over every unbroken run of classes in a file. */
function migrateTones(source) {
  let changes = 0
  const next = source.replace(/[^'"`\n{}]+/g, (run) => {
    if (!/-(?:\d{2,3}|\[)/.test(run)) return run
    let count = 0
    const tokens = run.split(/(\s+)/).map(token => {
      for (const [from, to] of SHADOWS_TONES) {
        if (!token.endsWith(from)) continue
        const before = token.slice(0, -from.length)
        if (before && !/:$/.test(before)) continue
        count += 1
        // A shadow that was a ring needs its variants on each class.
        return to ? to.split(' ').map(name => `${before}${name}`).join(' ') : ''
      }
      return token.replace(/^((?:[^\s:]+:)*!?)text-\[(\d+(?:\.5)?)px\]$/, (whole, prefix, px) => {
        const name = PIXEL_SIZES[px] ?? HALF_PIXEL_SIZES[px] ?? NEAREST_SIZES[px]
        if (!name) return whole
        count += 1
        return `${prefix}text-${name}`
      })
    })
    count += tonesPass(tokens)
    if (!count) return run
    changes += count
    const lead = run.match(/^\s*/)[0]
    const trail = run.match(/\s*$/)[0]
    const inner = tokens.join('').trim().replace(/(\S)[ \t]{2,}/g, '$1 ')
    return `${lead}${inner}${inner ? trail : ''}`
  })
  return [next, changes]
}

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
  if (JUDGED) {
    tokens = tokens.map(token => token.replace(/^((?:[\w-]+:)*!?)text-\[(\d+\.5)px\]$/, (whole, prefix, px) => {
      const name = HALF_PIXEL_SIZES[px]
      if (!name) return whole
      changes += 1
      return `${prefix}text-${name}`
    }))
  }
  // Light/dark pairs: `V:util-light[/a]` with `dark:V:util-dark[/a]` (or `V:dark:`).
  for (const [util, light, dark, named] of [...PAIRS, ...(JUDGED ? PAIRS_JUDGED : [])]) {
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
  if (JUDGED) changes += judgedPass(tokens)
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
  if (SKIP_EXTRA?.test(rel)) continue
  const source = readFileSync(file, 'utf8')
  let fileChanges = 0
  if (TONES) {
    const [next, changes] = migrateTones(source)
    if (!changes) continue
    total += changes
    perFile.push([changes, rel])
    if (WRITE) writeFileSync(file, next)
    continue
  }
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
