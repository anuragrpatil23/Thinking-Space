// What a test file left in the program that ran it. The next file goes into that program only when the answer is
// nothing: it would else see what another file did, and pass or fail for that.
// What cannot be looked into is a package of node_modules that keeps something for itself. So only the packages
// named here may stay loaded; any other one ends the program (add one after reading that it keeps nothing of a page).

import { builtinModules, createRequire } from 'node:module'
import { availableParallelism, totalmem } from 'node:os'
import { mocks } from '@vitest/spy'

const STAYS = new Set(`react react-dom scheduler react-markdown remark-gfm lucide-react @phosphor-icons/react @floating-ui/dom
  @radix-ui/react-slot @radix-ui/react-tooltip @radix-ui/react-switch class-variance-authority clsx tailwind-merge
  @codemirror/view @codemirror/state @codemirror/language @codemirror/search @codemirror/commands @codemirror/autocomplete @codemirror/lang-yaml @codemirror/lang-python @codemirror/lang-markdown
  @codemirror/lang-json @codemirror/lang-javascript @codemirror/lang-html @codemirror/lang-css @codemirror/lang-sql @lezer/highlight
  js-yaml uuid xlsx feedsmith pako fractional-indexing @noble/hashes @noble/ciphers css-tree jsdom typescript electron three
  vitest vite-node @vitest/runner`.split(/\s+/))
/** Loaded anew for every file, like the app's own modules, because they do keep something: the page, the databases, the plug-ins. */
export const NEW_FOR_EACH = [/@testing-library\//, /\/dexie\//, /fake-indexeddb/, /@capacitor\/core/, /\/react-router(-dom)?\//]

/** One program for each core: together no more than half of a small Mac. */
const MOST_MEMORY = Math.min(1.2e9, totalmem() / 2 / availableParallelism())

const require = createRequire(import.meta.url)
const NODE = builtinModules.filter((name) => !/^_|^(sys|punycode|wasi|inspector|trace_events|repl|domain)/.test(name))
// vitest's own, which it sets for every file.
const isVitests = (key) => /^__(vitest|VITEST)/.test(String(key)) || ['console', 'afterEach'].includes(key) || (typeof key === 'symbol' && /jest|chai|vitest|expect|matchers-object/i.test(String(key)))

/** Every property of an object with what it holds; a getter is held itself, never called. */
function parts(thing) {
  const all = Object.getOwnPropertyDescriptors(thing)
  return new Map(Reflect.ownKeys(all).map((key) => [key, all[key].get ?? all[key].value]))
}
const isThing = (value) => value !== null && (typeof value === 'object' || typeof value === 'function')
const hears = () => process.eventNames().map((name) => `${String(name)} ${process.listenerCount(name)}`).sort().join()
const busyWith = () => {
  const count = {}
  for (const kind of process.getActiveResourcesInfo()) count[kind] = (count[kind] ?? 0) + 1
  return count
}

export function whatStands() {
  // Node makes these when they are first asked for.
  void [process.stdout, process.stderr, process.allowedNodeEnvironmentFlags]
  const looked = new Map([[globalThis, ['the page of globals', parts(globalThis)]]])
  const look = (name, thing) => { if (isThing(thing) && !looked.has(thing)) looked.set(thing, [name, parts(thing)]) }
  for (const [key, value] of parts(globalThis)) {
    if (isVitests(key) || !isThing(value) || key === 'process') continue
    look(String(key), value)
    look(`${String(key)}.prototype`, value.prototype)
  }
  for (const name of NODE) look(name, require(name))
  return { looked, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), env: { ...process.env }, folder: process.cwd(), hears: null, busy: busyWith() }
}

const isOwnEnv = (key) => /^(VITEST_|SSR$|NODE_ENV$|TEST$|VITEST$|DEV$|PROD$|MODE$|BASE_URL$)/.test(key)

/** A package that is still being loaded when the page goes, or that a module of the app then asks for, looks at Node's
 *  own `navigator`, which says "MacIntel" on a Mac, and keeps that: CodeMirror then heard ⌘ in place of Ctrl in every
 *  file after. So the program ends when anything was. */
export const stillLoading = (modules) => [...modules].find(([, one]) => one.evaluated === false)?.[0] ?? null

/** What is left, in words; null when nothing is. Globals a file only added are taken away here. */
export async function leftBehind(before, modules, asked) {
  for (const key of modules.keys()) {
    const at = key.lastIndexOf('/node_modules/')
    if (at < 0) continue
    const name = key.slice(at + 14).split('/').slice(0, key[at + 14] === '@' ? 2 : 1).join('/')
    if (!STAYS.has(name) && !NEW_FOR_EACH.some((one) => one.test(key))) return `package ${name}`
  }
  // vitest remembers what a file stubbed: the next one's `unstubAllGlobals` would put that back over its own.
  const { vi } = await import('vitest')
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  if (vi.isFakeTimers()) vi.useRealTimers()
  // It remembers every spy too, also one already put back: the next file's `restoreAllMocks` gave its page the
  // `addEventListener` of this one, and what listened there heard nothing.
  vi.restoreAllMocks()
  mocks.clear()
  // What a package asks for with `require` is kept by Node and not by vitest.
  for (const path of Object.keys(require.cache)) if (NEW_FOR_EACH.some((one) => one.test(path))) delete require.cache[path]
  for (const key of Reflect.ownKeys(globalThis)) {
    if (!isVitests(key) && !before.looked.get(globalThis)[1].has(key)) try { delete globalThis[key] } catch { /* named below */ }
  }
  // vitest puts Node's own back as a plain value when the page goes.
  if (before.navigator) Object.defineProperty(globalThis, 'navigator', before.navigator)
  // vitest puts in its own reader of source maps, once, with the first file.
  const ofErrors = before.looked.get(Error)[1]
  if (before.hears === null) ofErrors.set('prepareStackTrace', Error.prepareStackTrace)
  for (const [thing, [name, had]] of before.looked) {
    const has = parts(thing)
    for (const key of new Set([...had.keys(), ...has.keys()])) {
      if (thing === globalThis && isVitests(key)) continue
      // Listeners are counted below; vitest puts in its own `exit`, once.
      if (thing === process && (key === 'exit' || String(key).startsWith('_'))) continue
      if (had.has(key) !== has.has(key) || !Object.is(had.get(key), has.get(key))) return `${name}: ${String(key)}`
    }
  }
  for (const key of new Set([...Object.keys(before.env), ...Object.keys(process.env)])) {
    if (!isOwnEnv(key) && before.env[key] !== process.env[key]) return `the environment: ${key}`
  }
  if (process.cwd() !== before.folder) return 'another working folder'
  if (before.hears !== null && before.hears !== hears()) return `listeners: ${hears()}`
  before.hears ??= hears()
  if (process.memoryUsage().rss > MOST_MEMORY) return 'much memory'
  // A timer, a file, a program, a module still at work. What just ends gets a moment, and quiet counts when it
  // lasts: between two modules of a chain nothing is asked for an instant.
  let still
  for (let turn = 0, quiet = 0; turn < 8; turn++) {
    const now = busyWith()
    still = Object.keys(now).find((kind) => now[kind] > (before.busy[kind] ?? 0)) ?? (asked() ? 'a module being loaded' : undefined)
    quiet = still ? 0 : quiet + 1
    if (quiet === 3) return null
    await new Promise((done) => setTimeoutReal(done, still ? 4 * turn : 2))
  }
  return `still at work: ${still ?? 'on and off'}`
}
const setTimeoutReal = setTimeout
