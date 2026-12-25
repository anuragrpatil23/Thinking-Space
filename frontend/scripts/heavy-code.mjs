// Code that is known to hold memory, or to keep the graphics process at work, after nobody needs it.
// Each kind was found in the installed app, with its megabytes (docs/contracts/ENERGY.md, "Memory").
// A personal tab may have none (`npm run tabs:check`); the app and the private folder have a count for each
// file, which may only go down (`npm run check`).
//
//   node scripts/heavy-code.mjs            every place, and what to do instead
//   node scripts/heavy-code.mjs --check    fails where a file has more than its saved count
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { saveLowered } from './lower-baseline.mjs'

const LINES = [
  [/\bfont\w*\s*[=:][^\n]*\/\s*(?:\w+\.)?(?:scale|zoom|k)\b/i, 'text sized by the zoom',
    'draw it at one size under a scaled context (ctx.scale(1 / zoom, 1 / zoom)): the browser keeps 0.8 MB for every new size of the system font'],
  [/\btransition(?:-\[|:|Property)[^\n;]*\bfont-?size\b|\bfont-?size\b[^\n;]*\d(?:ms|s)\b/i, 'an animated text size',
    'change the size at once and animate a transform from the old size to the new one (ExplorerGreetingBlock): every frame is a new size of the system font, and the browser keeps 0.8 MB for each'],
  [/translate3d\(|translateZ\(|\bwill-change|\bwillChange\b/, 'a layer that may stay for good',
    'a plain translate(); a hint only while it moves, taken off when it stops: a layer is a picture of its own, up to three times the window'],
  [/\bbackdrop-blur|backdropFilter/, 'glass', 'a solid ground (bg-card, bg-sheet): a blur costs as much as the rest of the page'],
  [/\binfinite\b|\banimate-(?:pulse|ping|bounce|spin)\b/, 'motion without an end',
    'LoadingStateBlock or `busy` while something loads; decoration comes to rest (useSteppedMotionBlock): while anything moves, some 200 MB of graphics memory are held'],
]
const MAP = 'a cache without an end'
const MAP_INSTEAD = 'defineTabReadCacheBlock({ maxAgeMs, atMost }) for what is read, or delete an entry when its time is over: what a file-level Map is given stays until the app closes'

/** Comments blanked, line numbers kept. */
const withoutComments = (text) => text
  .replace(/\/\*[\s\S]*?\*\//g, (all) => all.replace(/[^\n]/g, ' '))
  .replace(/(^|[^:'"`\\])\/\/.*$/gm, (all, lead) => lead + ' '.repeat(all.length - lead.length))

/** `[{ line, what, instead }]` for one file's text. */
export function findHeavyCode(text) {
  const code = withoutComments(text)
  const found = []
  code.split('\n').forEach((line, index) => {
    for (const [pattern, what, instead] of LINES) if (pattern.test(line)) found.push({ line: index + 1, what, instead })
  })
  for (const at of code.matchAll(/^(?:export )?(?:const|let) (\w+)(?:: [^=\n]+)? = new Map\b/gm)) {
    const name = at[1]
    if (!new RegExp(`\\b${name}\\.set\\(`).test(code)) continue
    if (new RegExp(`\\b${name}\\.(?:delete|clear)\\(`).test(code) || new RegExp(`(?<!(?:const|let) )\\b${name} = new Map`).test(code)) continue
    found.push({ line: code.slice(0, at.index).split('\n').length, what: MAP, instead: MAP_INSTEAD })
  }
  return found
}

const FRONTEND = fileURLToPath(new URL('..', import.meta.url))
/** Every place under `root`; a private folder inside it counts for itself. */
export function heavyPlaces(root) {
  const isApp = resolve(root) === resolve(FRONTEND, 'src')
  return readdirSync(root, { recursive: true }).filter((file) => /\.tsx?$/.test(file) && !/(?:^|\/)(?:tests|node_modules)\//.test(file)
    && !(isApp && /^personal_extension\/(?:thinkingspace-personal|my-tabs)\//.test(file))).sort()
    .flatMap((file) => findHeavyCode(readFileSync(join(root, file), 'utf-8')).map((one) => ({ file, ...one })))
}

export function countHeavy(places) {
  const counts = {}
  for (const { file, what } of places) (counts[file] ??= {})[what] = (counts[file][what] ?? 0) + 1
  return counts
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const option = (name, otherwise) => { const at = process.argv.indexOf(name); return at < 0 ? otherwise : process.argv[at + 1] }
  const baseline = resolve(option('--baseline', join(FRONTEND, 'tests/heavyCodeBaseline.json')))
  const places = heavyPlaces(resolve(option('--root', join(FRONTEND, 'src'))))
  const now = countHeavy(places)
  const say = ({ file, line, what, instead }) => `  ${file}:${line}  ${what}\n      do: ${instead}`
  if (process.argv.includes('--check')) {
    const may = JSON.parse(readFileSync(baseline, 'utf-8'))
    const more = places.filter(({ file, what }) => now[file][what] > (may[file]?.[what] ?? 0))
    saveLowered(baseline, now)
    if (more.length > 0) console.error(`Heavier than it may be (docs/contracts/ENERGY.md, "Memory"). Do not raise the number.\n${more.map(say).join('\n')}`)
    process.exitCode = more.length > 0 ? 1 : 0
  } else {
    for (const one of places) console.log(say(one))
    console.log(`${places.length} places`)
  }
}
