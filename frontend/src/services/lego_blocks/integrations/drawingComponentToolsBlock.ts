// `thinkspc drawing components | add | update | share`: the drawing kit's
// components on disk. The shelf is the drawing-kit repo (THINKSPC_DRAWING_KIT,
// else the linked code folder named drawing-kit). A drawing holds its own copies;
// a finished page holds them as marked blocks. Rules on files and pages are
// units/drawingComponentsBlock.ts (pure). Guide: src/skills/drawings/SKILL.md.

import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import {
  DRAWING_COMPONENT_ENTRY_BLOCK, DRAWING_COMPONENT_NAME_BLOCK, DRAWING_COMPONENTS_FILE_BLOCK, DRAWING_COMPONENTS_FOLDER_BLOCK, DRAWING_KIT_CORE_CALLS_BLOCK,
  drawingComponentClosureBlock, drawingComponentIdBlock, formatDrawingComponentsListBlock, packedDrawingComponentsBlock, parseDrawingComponentsListBlock,
  swapPackedDrawingComponentBlock, unknownDrawingKitCallsBlock, writeDrawingComponentTagsBlock, type DrawingComponentsListBlock,
} from '../units/drawingComponentsBlock'
import { drawingComponentCallNameBlock } from '../units/drawingKitComponentsBlock'
import { drawingComponentShaBlock } from '../units/drawingPackBlock'
import { linkedFoldersFileBlock } from './drawingCodeReposBlock'
import { atomicTempPathBlock } from '../units/atomicWriteNamingBlock'
import type { DrawingAddInput, DrawingComponentsInput, DrawingShareInput, DrawingToolResult, DrawingUpdateInput } from '../units/drawingCapabilityBlock'

export interface DrawingSourceBlock { name: string; folder: string; source: string }
type Version = number | 'local'

const isFolder = (p: string) => { try { return fs.statSync(p).isDirectory() } catch { return false } }
const readOr = (p: string): string | null => { try { return fs.readFileSync(p, 'utf8') } catch { return null } }
/** Written beside, then renamed over: a write never truncates the file it replaces (docs/contracts/DURABILITY.md, rule 2). */
const writeAtomic = (file: string, text: string) => { const tmp = atomicTempPathBlock(file); fs.writeFileSync(tmp, text); fs.renameSync(tmp, file) }

/** Where the shelf is: THINKSPC_DRAWING_KIT, else a linked code folder named drawing-kit. */
export function drawingKitShelfBlock(): string {
  const env = process.env.THINKSPC_DRAWING_KIT
  if (env) { if (!isFolder(env)) throw new Error(`THINKSPC_DRAWING_KIT names ${env}, which is not a folder.`); return env }
  let linked: { path: string; kind?: string }[] = []
  try { linked = JSON.parse(fs.readFileSync(linkedFoldersFileBlock(), 'utf8')) } catch { /* none */ }
  const hit = linked.find((f) => f.kind === 'code' && path.basename(f.path) === 'drawing-kit' && isFolder(f.path))
  if (hit) return hit.path
  throw new Error('The drawing kit repo is not linked on this computer. Clone it (git clone git@github.com:anuragrpatil23/drawing-kit.git), then link the folder in Thinking Space (Settings, linked code folders), or set THINKSPC_DRAWING_KIT to its path.')
}

/** Every file under a folder, by its path from there. */
function filesOf(dir: string): Map<string, Buffer> {
  const out = new Map<string, Buffer>()
  const walk = (d: string, rel: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.DS_Store') continue
      const full = path.join(d, e.name), r = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) walk(full, r); else if (e.isFile()) out.set(r, fs.readFileSync(full))
    }
  }
  if (isFolder(dir)) walk(dir, '')
  return out
}
const sameFiles = (a: string, b: string) => {
  const x = filesOf(a), y = filesOf(b)
  return x.size === y.size && [...x].every(([k, v]) => y.get(k)?.equals(v))
}

/** How a drawing is found, and the drawing kit's script, put beside a page that has none. */
interface BenchBlock {
  find: (name: string, inside?: string) => DrawingSourceBlock
  kitSource?: () => string
}

// ---- the shelf
const shelfVersions = (shelf: string, name: string): number[] =>
  isFolder(path.join(shelf, name)) ? fs.readdirSync(path.join(shelf, name)).filter((v) => /^[1-9]\d*$/.test(v) && isFolder(path.join(shelf, name, v))).map(Number).sort((a, b) => a - b) : []
const shelfNames = (shelf: string) => fs.readdirSync(shelf, { withFileTypes: true }).filter((e) => e.isDirectory() && DRAWING_COMPONENT_NAME_BLOCK.test(e.name) && shelfVersions(shelf, e.name).length).map((e) => e.name).sort()
const newest = (shelf: string, name: string) => shelfVersions(shelf, name).slice(-1)[0] ?? null
const about = (folder: string) => (readOr(path.join(folder, 'README.md')) ?? '').split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('#')) ?? ''
const listIn = (folder: string) => parseDrawingComponentsListBlock(readOr(path.join(folder, DRAWING_COMPONENTS_FILE_BLOCK)), path.join(folder, DRAWING_COMPONENTS_FILE_BLOCK))

// ---- a drawing
const heldFolder = (d: DrawingSourceBlock, name: string, v: Version) => path.join(d.folder, DRAWING_COMPONENTS_FOLDER_BLOCK, name, String(v))
const ownList = (d: DrawingSourceBlock) => listIn(d.folder)
const closure = (d: DrawingSourceBlock, own: DrawingComponentsListBlock) => drawingComponentClosureBlock(own, (n, v) => listIn(heldFolder(d, n, v)))

/** Copy a shelf version, and what it uses, into the drawing where missing. */
const bring = (shelf: string, d: DrawingSourceBlock, name: string, v: number) => {
  const to = heldFolder(d, name, v)
  if (!isFolder(to)) {
    const from = path.join(shelf, name, String(v))
    if (!isFolder(from)) throw new Error(`The shelf has no ${name} version ${v}.`)
    fs.cpSync(from, to, { recursive: true })
  }
  for (const [n, dv] of Object.entries(listIn(to))) {
    if (dv === 'local') throw new Error(`${name} ${v} uses ${n} at "local", which is not on the shelf.`)
    bring(shelf, d, n, dv)
  }
}

/**
 * Write the list and the page's tags. A copy no one uses any more is removed
 * only when the shelf holds the same files; any other (a "local" one, one
 * changed in this drawing, one whose shelf version is gone) is the only copy,
 * so it stays where it is and is named in `kept` (docs/contracts/DURABILITY.md:
 * clean-up never deletes the only copy).
 */
const settle = ({ kitSource }: BenchBlock, d: DrawingSourceBlock, own: DrawingComponentsListBlock) => {
  const held = closure(d, own)
  const kitFile = path.join(d.folder, 'drawing-kit.js')
  if (held.length && !fs.existsSync(kitFile)) {
    if (!kitSource) throw new Error(`${d.name} has no drawing-kit.js beside it.`)
    writeAtomic(kitFile, kitSource())
  }
  writeAtomic(path.join(d.folder, DRAWING_COMPONENTS_FILE_BLOCK), formatDrawingComponentsListBlock(own))
  writeAtomic(d.source, writeDrawingComponentTagsBlock(fs.readFileSync(d.source, 'utf8'), held))
  let shelf: string | null = null
  try { shelf = drawingKitShelfBlock() } catch { /* no shelf: nothing can be shown to be a spare copy */ }
  const keep = new Set(held.map((c) => `${c.name}/${c.version}`)), root = path.join(d.folder, DRAWING_COMPONENTS_FOLDER_BLOCK)
  const removed: string[] = [], kept: string[] = []
  if (isFolder(root)) for (const n of fs.readdirSync(root)) {
    if (!isFolder(path.join(root, n))) continue
    for (const v of fs.readdirSync(path.join(root, n))) {
      const at = path.join(root, n, v)
      if (keep.has(`${n}/${v}`) || !isFolder(at)) continue
      const onShelf = shelf && /^[1-9]\d*$/.test(v) && isFolder(path.join(shelf, n, v))
      if (onShelf && sameFiles(at, path.join(shelf!, n, v))) { fs.rmSync(at, { recursive: true }); removed.push(`${n} ${v}`) }
      else kept.push(`${n} ${v} (${v === 'local' ? 'not shared yet' : onShelf ? `changed from ${v} on the shelf` : 'not on the shelf'}): ${at}`)
    }
    if (!fs.readdirSync(path.join(root, n)).length) fs.rmdirSync(path.join(root, n))
  }
  return { held, removed, kept }
}
/** What settle kept, said plainly; empty when nothing was. */
const keptLines = (kept: string[]) => kept.length ? `\nKept, though the page no longer uses ${kept.length > 1 ? 'them' : 'it'}, because ${kept.length > 1 ? 'each is' : 'it is'} the only copy:\n${kept.map((k) => `  ${k}`).join('\n')}\nShare it, put it back in components.json, or delete the folder yourself.` : ''
const heldLine = (held: ReturnType<typeof closure>) => held.map((c) => `${drawingComponentIdBlock(c.name, c.version)}${c.for.includes('page') ? '' : ` (for ${c.for.join(', ')})`}`).join(', ')

// ---- the commands

/** What a finished page holds, and what has moved on since. */
async function pageReport(page: string, shelf: string | null, shelfNote: string): Promise<DrawingToolResult> {
  const lines: string[] = []
  const file = path.resolve(page), html = fs.readFileSync(file, 'utf8'), packed = packedDrawingComponentsBlock(html)
  if (!packed.length) return { path: file, report: `${file} holds no drawing kit components.` }
  lines.push(`${path.basename(file)} holds:`)
  for (const c of packed) {
    const sha = await drawingComponentShaBlock(new TextEncoder().encode(c.code)), n = shelf && newest(shelf, c.name)
    lines.push(`  ${c.id}${c.for === 'page' ? '' : ` (for ${c.for})`}${c.sha256 && sha !== c.sha256 ? ': changed in this page' : ''}${n && String(n) !== c.version ? `: the shelf has ${n}; thinkspc drawing update ${c.name} --page "${file}"` : ''}`)
  }
  return { path: file, report: lines.concat(shelfNote ? ['', shelfNote] : []).join('\n') }
}

/** What a drawing holds, how each stands to the shelf, and the calls nothing answers. */
function drawingLines(d: DrawingSourceBlock, shelf: string | null): string[] {
  const held = closure(d, ownList(d))
  const lines = ['', held.length ? `${d.name} holds:` : `${d.name} holds no components.`]
  for (const c of held) {
    const n = shelf && newest(shelf, c.name)
    const changed = shelf && c.version !== 'local' && isFolder(path.join(shelf, c.name, String(c.version))) && !sameFiles(heldFolder(d, c.name, c.version), path.join(shelf, c.name, String(c.version)))
    const state = c.version === 'local' ? 'not shared yet' : [changed ? `changed from ${c.version} on the shelf` : '', n && n > (c.version as number) ? `the shelf has ${n}` : ''].filter(Boolean).join('; ') || 'as on the shelf'
    lines.push(`  ${drawingComponentIdBlock(c.name, c.version)}${c.for.includes('page') ? '' : ` (for ${c.for.join(', ')})`}: ${state}`)
  }
  const unknown = unknownDrawingKitCallsBlock(fs.readFileSync(d.source, 'utf8'), DRAWING_KIT_CORE_CALLS_BLOCK, held.filter((c) => c.for.includes('page')).map((c) => c.name))
  if (unknown.length) lines.push('', `The page calls ${unknown.map((n) => `kit.${n}`).join(', ')}, which ${unknown.length > 1 ? 'are' : 'is'} neither the drawing kit's own nor a component it holds.`)
  return lines
}

async function components(bench: BenchBlock, input: DrawingComponentsInput): Promise<DrawingToolResult> {
  let shelf: string | null = null, shelfNote = ''
  try { shelf = drawingKitShelfBlock() } catch (e) { shelfNote = (e as Error).message }
  if (input.page) return pageReport(input.page, shelf, shelfNote)
  const lines: string[] = []
  if (shelf) {
    const names = shelfNames(shelf)
    lines.push(names.length ? `The drawing kit (${shelf}):` : `The drawing kit (${shelf}) has no components yet. Make one in a drawing: thinkspc drawing add <name> --new --drawing <drawing>, then share it.`)
    for (const n of names) { const v = newest(shelf, n)!; lines.push(`  ${n} ${v}  kit.${drawingComponentCallNameBlock(n)}()  ${about(path.join(shelf, n, String(v)))}`) }
  } else lines.push(shelfNote)
  if (input.drawing) {
    const d = bench.find(input.drawing, input.in)
    return { path: d.source, report: lines.concat(drawingLines(d, shelf)).join('\n') }
  }
  return { path: shelf ?? '', report: lines.join('\n') }
}

/** Starts a component inside a drawing, not shared yet. */
function startNew(bench: BenchBlock, d: DrawingSourceBlock, own: DrawingComponentsListBlock, name: string, call: string): DrawingToolResult {
  let shelf: string | null = null
  try { shelf = drawingKitShelfBlock() } catch { /* a new one needs no shelf yet */ }
  if (shelf && newest(shelf, name)) throw new Error(`The shelf already has ${name} (version ${newest(shelf, name)}). Add that one, or pick another name.`)
  const at = heldFolder(d, name, 'local')
  if (fs.existsSync(at)) throw new Error(`${d.name} already has a copy at ${at}, not listed in components.json. Nothing was written. To use it, put "${name}": "local" back in components.json; to start afresh, move that folder away first.`)
  fs.mkdirSync(at, { recursive: true })
  fs.writeFileSync(path.join(at, DRAWING_COMPONENT_ENTRY_BLOCK), `// ${name}: one piece of a drawing, for any drawing. The page calls kit.${call}({ THREE, ... }).\n// Make your own three.js objects with the THREE you are given; never a renderer, a camera or a step bar: those are the page's.\nkit.component('${name}', ({ THREE, ...options }, kit) => {\n  const object = new THREE.Group()\n\n  return { object }\n})\n`)
  fs.writeFileSync(path.join(at, 'README.md'), `# ${name}\n\nOne line: what it draws.\n\n\`\`\`js\nconst x = kit.${call}({ THREE })\nscene.add(x.object)\n\`\`\`\n\nOptions, what it gives back, and its units (see the drawing kit's CONVENTIONS.md).\n`)
  const { held, kept } = settle(bench, d, { ...own, [name]: 'local' })
  return { path: path.join(at, DRAWING_COMPONENT_ENTRY_BLOCK), report: `Started ${name} in ${d.name}: ${path.join(at, DRAWING_COMPONENT_ENTRY_BLOCK)}\nThe page can call kit.${call}(...) now. When a second drawing could use it: thinkspc drawing share ${name} --drawing ${d.name}\nComponents: ${heldLine(held)}${keptLines(kept)}` }
}

async function add(bench: BenchBlock, input: DrawingAddInput): Promise<DrawingToolResult> {
  const { name } = input
  if (!DRAWING_COMPONENT_NAME_BLOCK.test(name)) throw new Error('A component is named in lowercase words joined by hyphens, like gpt-block.')
  const call = drawingComponentCallNameBlock(name)
  if (DRAWING_KIT_CORE_CALLS_BLOCK.includes(call)) throw new Error(`kit.${call} is already the drawing kit's own. Pick another name, like ${name}-part.`)
  if (!input.drawing) throw new Error(`Say which drawing: thinkspc drawing add ${name} --drawing <drawing>.`)
  const d = bench.find(input.drawing, input.in), own = ownList(d)
  if (name in own) throw new Error(`${d.name} already has ${name} ${own[name]}. To move it on: thinkspc drawing update ${name} --drawing ${d.name}.`)
  if (input.new) return startNew(bench, d, own, name, call)
  const shelf = drawingKitShelfBlock(), n = newest(shelf, name)
  if (!n) throw new Error(`The drawing kit has no ${name}. See what it has: thinkspc drawing components. Or start one here: thinkspc drawing add ${name} --new --drawing ${d.name}`)
  const v = input.version ? Number(input.version) : n
  if (!shelfVersions(shelf, name).includes(v)) throw new Error(`The shelf has ${name} ${shelfVersions(shelf, name).join(', ')}, not ${input.version}.`)
  bring(shelf, d, name, v)
  const { held, kept } = settle(bench, d, { ...own, [name]: v })
  return { path: d.source, report: `Added ${name} ${v} to ${d.name}. The page calls it as kit.${call}(...).\n${about(path.join(shelf, name, String(v)))}\nIts note: ${path.join(heldFolder(d, name, v), 'README.md')}\nComponents: ${heldLine(held)}${keptLines(kept)}` }
}

/** Swaps one component inside a finished page, and nothing else. */
async function updateInPage(page: string, shelf: string, name: string, n: number): Promise<DrawingToolResult> {
  const file = path.resolve(page), html = fs.readFileSync(file, 'utf8')
  const was = packedDrawingComponentsBlock(html).filter((c) => c.name === name)
  if (!was.length) throw new Error(`${path.basename(file)} holds no ${name}.`)
  if (was.length > 1) throw new Error(`${path.basename(file)} holds ${name} more than once (${was.map((c) => c.id).join(', ')}): update its drawing's source and build it again.`)
  const c = was[0]
  if (c.version === String(n)) return { path: file, report: `${path.basename(file)} already has ${name} ${n}, the newest.` }
  const sha = await drawingComponentShaBlock(new TextEncoder().encode(c.code))
  // a change made in the finished page exists nowhere else, so it is never written over, --force or not
  if (c.sha256 && sha !== c.sha256) throw new Error(`${name} was changed inside ${path.basename(file)}, and that change is in no other file. Nothing was written. Carry the change into the drawing's source and build it again.`)
  const oldUses = c.version === 'local' ? null : JSON.stringify(listIn(path.join(shelf, name, c.version))), newUses = JSON.stringify(listIn(path.join(shelf, name, String(n))))
  if (oldUses !== newUses) throw new Error(`${name} ${n} uses other components than ${c.version} did, so it cannot be swapped alone. Update the drawing's source (thinkspc drawing update ${name} --drawing <drawing>) and build it again.`)
  const bytes = fs.readFileSync(path.join(shelf, name, String(n), DRAWING_COMPONENT_ENTRY_BLOCK))
  writeAtomic(file, swapPackedDrawingComponentBlock(html, c, { version: n, code: bytes.toString('utf8'), sha256: await drawingComponentShaBlock(bytes) }))
  return { path: file, report: `${path.basename(file)}: ${name} ${c.version} -> ${n}. Every other byte is as it was. Look at the page now: thinkspc drawing check "${file}"` }
}

async function update(bench: BenchBlock, input: DrawingUpdateInput): Promise<DrawingToolResult> {
  const { name } = input, shelf = drawingKitShelfBlock(), n = newest(shelf, name)
  if (!n) throw new Error(`The drawing kit has no ${name}.`)
  if (input.page) return updateInPage(input.page, shelf, name, n)
  if (!input.drawing) throw new Error(`Say which: thinkspc drawing update ${name} --drawing <drawing>, or --page <finished page>.`)
  const d = bench.find(input.drawing, input.in), own = ownList(d), c = own[name]
  if (c === undefined) throw new Error(`${d.name} does not use ${name} itself. Add it: thinkspc drawing add ${name} --drawing ${d.name}`)
  if (c === 'local') throw new Error(`${d.name}'s ${name} is not shared yet, so there is nothing newer. Share it: thinkspc drawing share ${name} --drawing ${d.name}`)
  if (c === n) return { path: d.source, report: `${d.name} already has ${name} ${n}, the newest.` }
  if (!sameFiles(heldFolder(d, name, c), path.join(shelf, name, String(c))) && !input.force) throw new Error(`${d.name}'s copy of ${name} ${c} was changed. Nothing was written. Share the change first (thinkspc drawing share ${name} --drawing ${d.name}), or run again with --force: the page then uses ${n}, and the changed copy stays where it is, unused.`)
  bring(shelf, d, name, n)
  const { held, removed, kept } = settle(bench, d, { ...own, [name]: n })
  return { path: d.source, report: `${d.name}: ${name} ${c} -> ${n}.${removed.length ? ` Removed copies the shelf also holds: ${removed.join(', ')}.` : ''}\nComponents: ${heldLine(held)}${keptLines(kept)}\nLook at every step now: thinkspc drawing check ${d.name}` }
}

/** Writes the shelf's own list of everything on it. */
function writeShelfIndex(shelf: string): void {
  const index = ['# The drawing kit', '', 'Shared components for Thinking Space drawings. Each version is a folder that never changes. Rules for a component: CONVENTIONS.md. How to use them: `thinkspc skill get --name drawings`.', '', '| Component | Newest | Call | What it draws |', '|---|---|---|---|',
    ...shelfNames(shelf).map((n) => { const v = newest(shelf, n)!; return `| ${n} | ${v} | \`kit.${drawingComponentCallNameBlock(n)}()\` | ${about(path.join(shelf, n, String(v)))} |` }), ''].join('\n')
  const readme = path.join(shelf, 'README.md'), old = readOr(readme) ?? ''
  // keep anything written after the table
  const tail = old.includes('\n## ') ? old.slice(old.indexOf('\n## ')) : ''
  writeAtomic(readme, index + tail)
}

/** Commits one version and the list, and says how that went. */
function commitVersion(shelf: string, version: string, message: string): string {
  if (!isFolder(path.join(shelf, '.git'))) return 'not committed: the shelf is not a git repository'
  try {
    execFileSync('git', ['-C', shelf, 'add', '--', version, 'README.md'], { stdio: 'pipe' })
    execFileSync('git', ['-C', shelf, 'commit', '-q', '-m', message, '--', version, 'README.md'], { stdio: 'pipe' })
    return 'committed in the drawing kit repo (not pushed)'
  } catch (e) { return `not committed: ${String((e as { stderr?: Buffer }).stderr ?? e).trim()}` }
}

async function share(bench: BenchBlock, input: DrawingShareInput): Promise<DrawingToolResult> {
  const { name } = input, shelf = drawingKitShelfBlock()
  if (!input.drawing) throw new Error(`Say which drawing's copy: thinkspc drawing share ${name} --drawing <drawing>.`)
  const d = bench.find(input.drawing, input.in), own = ownList(d), held = closure(d, own)
  const mine = held.filter((c) => c.name === name)
  if (!mine.length) throw new Error(`${d.name} holds no ${name}.`)
  if (mine.length > 1) throw new Error(`${d.name} holds ${name} at ${mine.map((c) => c.version).join(' and ')}. Say which with --version.`)
  const c = mine[0].version, from = heldFolder(d, name, c)
  if (c !== 'local' && sameFiles(from, path.join(shelf, name, String(c)))) return { path: from, report: `${name} ${c} in ${d.name} is the same as on the shelf. Nothing to share.` }
  if (!fs.existsSync(path.join(from, DRAWING_COMPONENT_ENTRY_BLOCK))) throw new Error(`${from} has no ${DRAWING_COMPONENT_ENTRY_BLOCK}.`)
  const notShared = Object.entries(listIn(from)).filter(([, v]) => v === 'local').map(([n]) => n)
  if (notShared.length) throw new Error(`${name} uses ${notShared.join(', ')}, not shared yet. Share ${notShared.length > 1 ? 'those' : 'it'} first.`)
  const next = (newest(shelf, name) ?? 0) + 1, to = path.join(shelf, name, String(next))
  if (fs.existsSync(heldFolder(d, name, next))) throw new Error(`${d.name} already has a folder ${heldFolder(d, name, next)}, kept from before. Nothing was written. Move it away, then share again.`)
  if (fs.existsSync(to)) throw new Error(`The shelf already has ${to}. Nothing was written.`)
  fs.cpSync(from, to, { recursive: true })
  const notes: string[] = []
  if (!fs.existsSync(path.join(to, 'README.md'))) { fs.writeFileSync(path.join(to, 'README.md'), `# ${name}\n\nOne line: what it draws.\n`); notes.push(`It had no README.md; one was started at ${path.join(to, 'README.md')}. Fill it in.`) }
  // the drawing now holds the shared version, under its number
  fs.renameSync(from, heldFolder(d, name, next))
  const ownNext = name in own ? { ...own, [name]: next } : own
  {
    // a component used through another: that one's list names the new number
    for (const u of mine[0].for) {
      if (u === 'page') continue
      const [un, uv] = [u.slice(0, u.lastIndexOf('@')), u.slice(u.lastIndexOf('@') + 1)]
      const f = path.join(heldFolder(d, un, uv === 'local' ? 'local' : Number(uv)), DRAWING_COMPONENTS_FILE_BLOCK)
      writeAtomic(f, formatDrawingComponentsListBlock({ ...listIn(path.dirname(f)), [name]: next }))
      notes.push(`${u} now names ${name} ${next}; share ${un} too, so the shelf's copy does.`)
    }
  }
  const { held: after, kept } = settle(bench, d, ownNext)
  if (kept.length) notes.push(keptLines(kept).trim())
  writeShelfIndex(shelf)
  const committed = commitVersion(shelf, `${name}/${next}`, input.message ? `${name} ${next}: ${input.message}` : `${name} ${next}, from the drawing ${d.name}`)
  return { path: to, report: [`Shared ${name} ${next} from ${d.name}: ${to}`, committed + '.', `${d.name} now holds ${name} ${next}. Components: ${heldLine(after)}`, ...notes].join('\n') }
}

/** `kitSource` is the drawing kit's script, put beside a page that has none. */
export function createDrawingComponentToolsBlock(find: BenchBlock['find'], kitSource?: () => string) {
  const bench: BenchBlock = { find, kitSource }
  return {
    components: (input: DrawingComponentsInput) => components(bench, input),
    add: (input: DrawingAddInput) => add(bench, input),
    update: (input: DrawingUpdateInput) => update(bench, input),
    share: (input: DrawingShareInput) => share(bench, input),
  }
}
