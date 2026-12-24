// What `weigh --vault real` measures with: each process's memory twice a second, and the names of
// what the page made and what it still holds.
import { execFile } from 'node:child_process'

const footprint = (pid) => new Promise((done) => execFile('/usr/bin/footprint', ['-p', String(pid)], { maxBuffer: 4e6 }, (_error, text) => done(String(text ?? ''))))
const inMb = (match) => (match ? Number(match[1]) * { B: 1 / 1048576, KB: 1 / 1024, MB: 1, GB: 1024 }[match[2]] : 0)
/** `js` is V8's own heap, which macOS lists under a number. */
async function held(pid) {
  const text = await footprint(pid)
  return { mb: Math.round(inMb(/Footprint: ([\d.]+) (B|KB|MB|GB)/i.exec(text))), js: Math.round(inMb(/^\s*([\d.]+) (B|KB|MB|GB)[^\n]*App-Specific Tag 16\b/m.exec(text))) }
}

/** What a process's memory is, by macOS's own names, largest first. 16 is V8's heap, 14 is the page's elements and styles. */
export async function memoryKinds(pid) {
  const rows = [...(await footprint(pid)).matchAll(/^\s*([\d.]+) (B|KB|MB|GB)(?:\s+[\d.]+ (?:B|KB|MB|GB)){2}\s+\d+\s+(.+)$/gm)].map((row) => [row[3].trim(), Math.round(inMb(row))])
  return Object.fromEntries(rows.filter(([name, mb]) => mb >= 3 && name !== 'TOTAL').slice(0, 10))
}

/** Starts to watch; `stop` gives the peak of each process and the line of the page over time. */
export function watchMemory(app, room, every = 500) {
  const started = Date.now()
  const rows = []
  let kinds = new Map()
  let on = true
  const loop = (async () => {
    while (on) {
      kinds = new Map(await app.evaluate(({ app: main }) => main.getAppMetrics().map((each) => [each.pid, each.name ?? each.type])).catch(() => [...kinds]))
      const at = Number(((Date.now() - started) / 1000).toFixed(1))
      const row = { at }
      await Promise.all(room.pids().filter((pid) => kinds.has(pid)).map(async (pid) => {
        const now = await held(pid)
        const kind = kinds.get(pid)
        row[kind] = { mb: (row[kind]?.mb ?? 0) + now.mb, js: (row[kind]?.js ?? 0) + now.js }
      }))
      rows.push(row)
      await new Promise((done) => setTimeout(done, every))
    }
  })()
  return {
    async stop() {
      on = false
      await loop
      const peak = {}
      for (const row of rows) for (const [kind, now] of Object.entries(row)) if (kind !== 'at' && now.mb > (peak[kind]?.mb ?? -1)) peak[kind] = { ...now, at: row.at }
      const all = rows.map((row) => Object.values(row).reduce((sum, each) => sum + (each.mb ?? 0), 0))
      return { peak, all: Math.max(0, ...all), page: rows.filter((_, i) => i % 4 === 0).map((row) => `${Math.round(row.at)}s ${row.Tab?.mb ?? 0}`).join(', ') }
    },
  }
}

const place = ({ functionName, url, lineNumber }) => `${functionName || '(no name)'} ${url.split('/').pop()}:${lineNumber + 1}`

/** Who asked for memory from now until the answer is asked for, in MB, by function and the way down to it: all that was made,
 *  thrown away or not, or (`onlyHeld`) what is still held then. */
export async function watchMaking(cdp, { onlyHeld = false } = {}) {
  await cdp.send('HeapProfiler.enable')
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 65536, includeObjectsCollectedByMajorGC: !onlyHeld, includeObjectsCollectedByMinorGC: !onlyHeld })
  return async () => {
    if (onlyHeld) await cdp.send('HeapProfiler.collectGarbage')
    const { profile } = await cdp.send('HeapProfiler.stopSampling')
    const own = new Map()
    const walk = (node, way) => {
      const here = [place(node.callFrame), ...way]
      if (node.selfSize) { const key = here.filter((each) => !/^\((root|program)\)|^\(no name\) :/.test(each)).slice(0, 4).join(' < '); own.set(key, (own.get(key) ?? 0) + node.selfSize) }
      for (const child of node.children) walk(child, here)
    }
    walk(profile.head, [])
    const lines = [...own].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([key, size]) => `${Math.round(size / 1e6)} MB ${key}`)
    return Object.assign(lines, { total: [...own.values()].reduce((sum, size) => sum + size, 0) / 1e6 })
  }
}
