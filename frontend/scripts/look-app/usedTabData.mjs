// Made-up data for every personal tab, as much as one in use has: 200 notes in each collection, 1,000 rows in each
// log. A tab says itself what it keeps (`defineTabCollectionOrch({ tab, name, fields })`); its files are bundled with
// everything but those calls left out, and run. A tab that keeps its data another way brings `--add-files`.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { build } from 'esbuild'

const NOTES = 200
const ROWS = 1000
const DEFINES = /\bdefineTab(?:Collection|Things|Log)Orch\(/
const WORDS = 'moon crater orbit dust tide rover signal harbour window garden letter paper engine valley river stone'.split(' ')
const DAY = 86_400_000
const KINDS = ['text', 'number', 'boolean', 'date', 'list', 'choice']

/** What an import gives here: the calls that say what a tab keeps are noted, everything else does nothing. */
const STAND_IN = `
const nothing = new Proxy(function () {}, { get: (_t, key) => (key === Symbol.toPrimitive ? () => '' : key === Symbol.iterator ? function* () {} : key === 'then' ? undefined : nothing), apply: () => nothing, construct: () => nothing })
const kind = (kind) => (first, second) => ({ kind, choices: kind === 'choice' ? first : undefined, fallback: second })
const tabField = Object.fromEntries(${JSON.stringify(KINDS)}.map((each) => [each, kind(each)]))
const note = (layout) => (def) => { globalThis.__tabData.push({ layout, ...def }); return def }
const known = { tabField, defineTabCollectionOrch: note('file'), defineTabThingsOrch: note('folder'), defineTabLogOrch: note('log') }
export default nothing
`

/** The names a file imports, each to be there: one that is missing would stop it before it says what it keeps. */
const importedNames = (text) => [...new Set([...text.matchAll(/\bimport\s+(?:type\s+)?(?:\w+\s*,\s*)?\{([^}]*)\}/g)]
  .flatMap(([, names]) => names.split(',').map((each) => each.replace(/\/\/.*$/gm, '').trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]).filter((each) => /^\w+$/.test(each) && each !== 'default')))]

async function definitions(file) {
  const names = [...new Set([...importedNames(readFileSync(file, 'utf8')), 'jsx', 'jsxs', 'Fragment'])]
  const { outputFiles } = await build({
    entryPoints: [file], bundle: true, write: false, format: 'iife', platform: 'neutral', logLevel: 'silent', jsx: 'automatic',
    plugins: [{ name: 'stand-in', setup(on) {
      on.onResolve({ filter: /.*/ }, ({ kind, path }) => (kind === 'entry-point' ? undefined : { path, namespace: 'stand-in' }))
      on.onLoad({ filter: /.*/, namespace: 'stand-in' }, () => ({ contents: `${STAND_IN}${names.map((each) => `const _${each} = known[${JSON.stringify(each)}] ?? nothing\nexport { _${each} as ${each} }\n`).join('')}`, loader: 'js' }))
    } }],
  })
  globalThis.__tabData = []
  try { new Function(outputFiles[0].text)() } catch { /* what was noted before it stopped still counts */ }
  return globalThis.__tabData.filter(({ tab, name }) => typeof tab === 'string' && typeof name === 'string')
}

const words = (n, count) => Array.from({ length: count }, (_, i) => WORDS[(n * 7 + i * 3 + (n >> 4)) % WORDS.length]).join(' ')
const value = ({ kind, choices, fallback }, n, now) => ({
  text: () => words(n, 3), number: () => (n * 37) % 500, boolean: () => n % 3 === 0, list: () => [WORDS[n % 16], WORDS[(n + 5) % 16]],
  date: () => new Date(now - (n % 180) * DAY).toISOString().slice(0, 10), choice: () => (Array.isArray(choices) ? choices[n % choices.length] : fallback),
}[kind]())
const isField = (each) => KINDS.includes(each?.kind)

function filesOf({ layout, tab, name, fields, columns, folder, path }, now) {
  if (layout === 'log') {
    const kinds = Object.entries(columns ?? {}).filter(([, each]) => isField(each))
    const cell = (each) => `"${String(Array.isArray(each) ? each.join('; ') : each).replaceAll('"', '""')}"`
    return [{ path: path ?? `personal-tabs/${tab}/${name}.csv`, text: `${kinds.map(([key]) => key).join(',')}\n${Array.from({ length: ROWS }, (_, n) => kinds.map(([, kind], i) => cell(i ? value(kind, n, now) : kind.kind === 'text' ? `row ${n}` : value(kind, n, now))).join(',')).join('\n')}\n` }]
  }
  return Array.from({ length: NOTES }, (_, n) => {
    const id = `${WORDS[n % 16]}-${String(n).padStart(4, '0')}`
    const at = new Date(now - n * DAY / 2).toISOString()
    const own = Object.entries(fields ?? {}).filter(([, each]) => isField(each)).map(([key, kind]) => `${key}: ${JSON.stringify(value(kind, n, now) ?? '')}`)
    const root = folder ?? `personal-tabs/${tab}/${name}`
    return { path: layout === 'folder' ? `${root}/${id}/${id}.md` : `${root}/${id}.md`, text: `---\ntitle: ${words(n, 2)} ${n}\n${own.join('\n')}\ntab_record: ${tab}/${name}\nid: ${id}\ncreated: ${at}\nupdated: ${at}\n---\n\n${words(n, 60 + (n % 200))}\n` }
  })
}

/** `[{ path, text }]` for every tab under `root` (src/personal_extension), the person's own in my-tabs/ too. */
export async function usedTabData(root, now = Date.now()) {
  const found = []
  for (const group of readdirSync(root).filter((each) => !each.includes('.'))) {
    const folder = realpathSync(join(root, group))
    if (!existsSync(folder)) continue
    for (const file of readdirSync(folder, { recursive: true })) {
      if (!/\.tsx?$/.test(file) || /(?:^|\/)(?:tests|node_modules)\//.test(file)) continue
      if (DEFINES.test(readFileSync(join(folder, file), 'utf8'))) found.push(...await definitions(join(folder, file)))
    }
  }
  return found.flatMap((each) => filesOf(each, now))
}
