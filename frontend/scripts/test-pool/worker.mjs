// One program that runs test files, one after another (pool.mjs).
import v8 from 'node:v8'

const send = process.send.bind(process)
process.__tinypool_state__ = { isChildProcess: true, isTinypoolWorker: true, workerData: null, workerId: process.pid }
const { collectVitestWorkerTests, runBaseTests, runVitestWorker, unwrapSerializableConfig } = await import('vitest/workers')
const { leftBehind, stillLoading, whatStands } = await import('./left-behind.mjs')

// The line to vitest, one for each file. What a file asked and has no answer to (`asked`) must be answered before
// the next one starts; and a line is heard until its last answer came, for vitest would wait a minute for a lost one.
const lines = new Set()
const asked = () => [...lines].some((line) => line.asked.size > 0)
process.on('message', (message) => {
  if (!message?.__tinypool_worker_message__) for (const line of lines) line.hear(message)
})
function newLine() {
  for (const line of lines) if (!line.asked.size) lines.delete(line)
  const line = { asked: new Set(), hear: () => {} }
  lines.add(line)
  return {
    serialize: (words) => { if (words.t === 'q' && words.i) line.asked.add(words.i); return v8.serialize(words) },
    deserialize: (bytes) => { const words = v8.deserialize(Buffer.from(bytes)); if (words.t === 's') line.asked.delete(words.i); return words },
    post: (bytes) => send(bytes),
    on: (hear) => { line.hear = hear },
  }
}

let moduleCache = null
// Looked at before anything waits: what was still being loaded when the page went.
let late = null
async function runTests(state, method) {
  const { exit } = process
  state.ctx.config = unwrapSerializableConfig(state.ctx.config)
  try { await runBaseTests(method, state) } finally {
    process.exit = exit
    moduleCache = state.moduleCache
    late = stillLoading(moduleCache)
  }
}
// What vitest's own worker (`vitest/dist/workers/forks.js`) is, read by it from this file.
export default {
  getRpcOptions: () => newLine(),
  runTests: (state) => runTests(state, 'run'),
  collectTests: (state) => runTests(state, 'collect'),
}

let before = null
process.on('message', async (message) => {
  if (!message?.__tinypool_worker_message__) return
  const began = process.cpuUsage()
  let left = null
  let error = null
  try {
    before ??= whatStands()
    await (message.method === 'run' ? runVitestWorker : collectVitestWorkerTests)(message.data)
    left = late ? `loaded without its page: ${late}` : await leftBehind(before, moduleCache, asked)
  } catch (caught) { error = caught }
  const { user, system } = process.cpuUsage(began)
  send({ __tinypool_worker_message__: true, left, error, cost: `${Math.round((user + system) / 1000)} ms of processor, ${Math.round(process.memoryUsage.rss() / 1e6)} MB` })
})
