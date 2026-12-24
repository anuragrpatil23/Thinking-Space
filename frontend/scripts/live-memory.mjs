// What the installed app holds in memory, process by process, and who holds it.
//   node scripts/live-memory.mjs watch [--every 30] [--times 120] [--out FILE]
// needs nothing but the running app. The rest needs the app opened with a port; when that is right,
// how, and how to put it back: docs/workflows/find-what-holds-memory.md
//   say [label]              every process, after a forced collection, and what the page's heap says
//   go ROUNDS SECONDS PLACE… walks the places in turn; `say` after each round (--each: after each place)
//   made SECONDS [PLACE]     what was allocated meanwhile, also what was thrown away, by who asked
//   snap FILE                a heap snapshot (holds the text of notes: outside the vault, delete it after)
//   dump FILE                Chromium's own account of every process, and how many sizes of system font are loaded
import { execFileSync } from 'node:child_process'
import { appendFileSync, createWriteStream, writeFileSync } from 'node:fs'

const PORT = 9333
const NAME = process.env.LIVE_APP_NAME ?? 'Thinking Space'
const args = process.argv.slice(2)
const option = (name, otherwise) => { const at = args.indexOf(name); return at < 0 ? otherwise : args.splice(at, 2)[1] }
const flag = (name) => { const at = args.indexOf(name); return at >= 0 && Boolean(args.splice(at, 1)) }
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const run = (program, list) => { try { return execFileSync(program, list, { encoding: 'utf8', maxBuffer: 1 << 27 }) } catch { return '' } }

/** macOS's own count, the number Activity Monitor shows. `footprint` says KB, MB or GB: read the unit. */
const megabytes = (pid) => {
  const [, amount, unit] = /phys_footprint: ([\d.]+) (KB|MB|GB)/.exec(run('/usr/bin/footprint', ['-p', String(pid)])) ?? []
  return amount ? Number(amount) * { KB: 1 / 1024, MB: 1, GB: 1024 }[unit] : 0
}
/** Every process of the app by what it says it is. Never by a word in its arguments: they all name each other's features. */
const processes = () => {
  const rows = run('/bin/ps', ['-axo', 'pid=,ppid=,args=']).split('\n')
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line)).filter(Boolean).map(([, pid, parent, what]) => ({ pid: Number(pid), parent: Number(parent), what }))
  const main = rows.find(({ what }) => what.split(' --')[0].endsWith(`/${NAME}.app/Contents/MacOS/${NAME}`))
  if (!main) throw new Error(`${NAME} is not running`)
  const kind = (what) => ({ 'gpu-process': 'graphics', renderer: 'page' })[/--type=([\w-]+)/.exec(what)?.[1]] ?? 'other'
  return [{ pid: main.pid, kind: 'main' }, ...rows.filter(({ parent }) => parent === main.pid).map(({ pid, what }) => ({ pid, kind: kind(what) }))]
}
const counted = () => {
  const sum = { main: 0, graphics: 0, page: 0, other: 0 }
  for (const { pid, kind } of processes()) sum[kind] += megabytes(pid)
  const all = Object.values(sum).reduce((a, b) => a + b, 0)
  return `all ${Math.round(all)} MB = ${Object.entries(sum).map(([kind, mb]) => `${kind} ${Math.round(mb)}`).join(', ')}`
}
const clock = () => new Date().toTimeString().slice(0, 8)

const connect = async (url) => {
  const socket = new WebSocket(url)
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail })
  const waiting = new Map(), heard = new Map()
  let last = 0
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (!message.id) return heard.get(message.method)?.(message.params)
    const [done, fail] = waiting.get(message.id)
    waiting.delete(message.id)
    if (message.error) fail(new Error(message.error.message))
    else done(message.result)
  }
  return {
    send: (method, params = {}) => new Promise((done, fail) => { waiting.set(++last, [done, fail]); socket.send(JSON.stringify({ id: last, method, params })) }),
    on: (method, act) => heard.set(method, act),
    end: () => socket.close(),
  }
}
const asked = async (what) => (await fetch(`http://127.0.0.1:${PORT}/json/${what}`)).json()

const say = async (page, label = '') => {
  await page.send('HeapProfiler.enable')
  for (let i = 0; i < 2; i++) await page.send('HeapProfiler.collectGarbage')
  await sleep(1500)
  const heap = await page.send('Runtime.getHeapUsage'), dom = await page.send('Memory.getDOMCounters')
  console.log(`${clock()} ${label.padEnd(28)} ${counted()}; heap ${Math.round(heap.usedSize / 1e6)} of ${Math.round(heap.totalSize / 1e6)}, elements ${dom.nodes}, listeners ${dom.jsEventListeners}`)
}
const goTo = (page, place) => page.send('Runtime.evaluate', { expression: `location.hash = ${JSON.stringify(place)}` })

const go = async (page, [rounds, seconds, ...places], each) => {
  await say(page, 'before')
  for (let round = 1; round <= Number(rounds); round++) {
    for (const place of places) {
      await goTo(page, place)
      await sleep(Number(seconds) * 1000)
      if (each) await say(page, `${round} ${place}`)
    }
    if (!each) await say(page, `round ${round}`)
  }
}
const made = async (page, [seconds, place]) => {
  await page.send('HeapProfiler.enable')
  await page.send('HeapProfiler.startSampling', { samplingInterval: 65536, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
  if (place) await goTo(page, place)
  await sleep(Number(seconds) * 1000)
  const { profile } = await page.send('HeapProfiler.stopSampling')
  const rows = []
  const walk = ({ callFrame, selfSize, children }, callers) => {
    const file = callFrame.url.split('/').pop().replace(/-[\w-]{8}\.js$/, '')
    const way = [`${callFrame.functionName || '·'}@${file}:${callFrame.columnNumber}`, ...callers].slice(0, 7)
    if (selfSize) rows.push([selfSize, way.join(' < ')])
    for (const child of children) walk(child, way)
  }
  walk(profile.head, [])
  console.log(`${Math.round(rows.reduce((sum, [size]) => sum + size, 0) / 1e6)} MB made in ${seconds} s; the largest makers:`)
  for (const [size, way] of rows.sort((a, b) => b[0] - a[0]).slice(0, 25)) console.log((size / 1e6).toFixed(1).padStart(7), way.slice(0, 400))
}
const snap = async (page, [file]) => {
  const out = createWriteStream(file, { mode: 0o600 })
  page.on('HeapProfiler.addHeapSnapshotChunk', ({ chunk }) => out.write(chunk))
  await page.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false })
  await new Promise((done) => out.end(done))
}
const dump = async ([file]) => {
  const browser = await connect((await asked('version')).webSocketDebuggerUrl), events = []
  browser.on('Tracing.dataCollected', ({ value }) => events.push(...value))
  const finished = new Promise((done) => browser.on('Tracing.tracingComplete', done))
  await browser.send('Tracing.start', { traceConfig: { includedCategories: ['disabled-by-default-memory-infra'], excludedCategories: ['*'], memoryDumpConfig: { triggers: [] } } })
  await browser.send('Tracing.requestMemoryDump', { levelOfDetail: 'detailed' })
  await browser.send('Tracing.end')
  await finished
  browser.end()
  writeFileSync(file, JSON.stringify(events), { mode: 0o600 })
  const names = new Map(events.filter(({ ph, name }) => ph === 'M' && name === 'process_name').map(({ pid, args: { name } }) => [pid, name]))
  for (const { ph, pid, args: { dumps } } of events) {
    if (ph !== 'v' || !dumps?.allocators) continue
    const size = (key, field = 'size') => parseInt(dumps.allocators[key]?.attrs?.[field]?.value ?? '0', 16)
    const tops = Object.keys(dumps.allocators).filter((key) => !key.includes('/')).map((key) => [key, size(key) / 1e6]).filter(([, mb]) => mb >= 3).sort((a, b) => b[1] - a[1])
    console.log(`${names.get(pid)}: ${tops.map(([key, mb]) => `${key} ${Math.round(mb)}`).join(', ')}`)
    // One table of the system font (its GPOS, 407 KB) lands in this bucket for every size and weight.
    const bucket = Object.keys(dumps.allocators).find((key) => /allocator\/buckets\/bucket_0*458752$/.test(key))
    if (names.get(pid) === 'Renderer' && bucket) console.log(`  sizes and weights of the system font: about ${Math.round(size(bucket, 'allocated_objects_size') / 458752)}`)
  }
}

const every = Number(option('--every', 30)), times = Number(option('--times', 120)), out = option('--out'), each = flag('--each')
const [command, ...rest] = args
if (command === 'watch') {
  for (let i = 0; i < times; i++) {
    const line = `${clock()} ${counted()}`
    if (out) appendFileSync(out, `${line}\n`)
    else console.log(line)
    if (i < times - 1) await sleep(every * 1000)
  }
} else if (['say', 'go', 'made', 'snap', 'dump'].includes(command)) {
  const pages = await asked('list').catch(() => { throw new Error(`Nothing answers on port ${PORT}: docs/workflows/find-what-holds-memory.md says how to open the app with one`) })
  const page = await connect(pages.find(({ type, url }) => type === 'page' && url.startsWith('ltm-app:')).webSocketDebuggerUrl)
  await { say: () => say(page, rest[0]), go: () => go(page, rest, each), made: () => made(page, rest), snap: () => snap(page, rest), dump: () => dump(rest) }[command]()
  page.end()
} else {
  console.error('live-memory.mjs watch | say | go | made | snap | dump: see the top of the file')
  process.exit(2)
}
