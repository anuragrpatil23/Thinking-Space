// The programs that run the test files. vitest starts one for every file; most of what a file then costs is
// Node, vitest, jsdom and React being loaded once more. Here a program takes the next file when nothing of the
// last one is left in it (left-behind.mjs says what is looked at), and is ended when something is.
// The app's own modules, the mocks and the page are new for every file, as they were.
// `OWN_PROCESS=1` gives every file a program of its own again: to see whether a failure comes from sharing.
// `TEST_POOL_SAYS=1` prints for each file what was left and what it cost.

import { fork } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import v8 from 'node:v8'
import { createMethodsRPC } from 'vitest/node'

const WORKER = join(process.cwd(), 'scripts/test-pool/worker.mjs')

/** A file that says nothing for so long is stuck in a loop, which no time limit of a test can end: it held up the whole
 *  run for as long as nobody looked. No test may take this long, and every test that ends is a word. */
const SILENT_MS = 180_000

/** Says something to a program that may be ending at this moment, on a busy Mac also a while after it was told to:
 *  without a callback Node throws that at the whole run. One that ends in the middle of its file is told by `exit`. */
export function tell(child, words) {
  if (child.connected) child.send(words, () => {})
}

async function environmentOf(file, config) {
  const code = await readFile(file, 'utf-8')
  const name = code.match(/@(?:vitest|jest)-environment\s+([\w-]+)\b/)?.[1] ?? config.environment ?? 'node'
  const words = code.match(/@(?:vitest|jest)-environment-options\s+(.+)/)?.[1]?.replace(/\*\/$/, '')
  return { name, options: words ? { [name]: JSON.parse(words) } : null }
}

export default (ctx, { execArgv, env }) => {
  const alone = Boolean(process.env.OWN_PROCESS)
  const most = Number(ctx.config.maxWorkers) || Math.max(1, availableParallelism() - 1)
  const living = new Set()
  let turn = 0

  function start(kind) {
    const child = fork(WORKER, [], { execArgv: [...ctx.config.poolOptions?.forks?.execArgv ?? [], ...execArgv], env, serialization: 'advanced', stdio: ['ignore', 'pipe', 'pipe', 'ipc'] })
    child.stdout.pipe(process.stdout, { end: false })
    child.stderr.pipe(process.stderr, { end: false })
    // Heard as long as the program lives: a file may still ask when it has ended, and the next one would wait for that answer.
    child.on('message', (message) => { if (!message?.__tinypool_worker_message__) worker.hear?.(message) })
    const worker = { child, kind, hear: null, ended: new Promise((done) => child.once('exit', done)) }
    living.add(worker)
    child.once('exit', () => living.delete(worker))
    // It could not be started, or not be ended: the first ends it too, and `end` tries the second again
    child.on('error', (error) => console.error(`A program that runs tests: ${error.message}`))
    return worker
  }
  function end(worker) {
    worker.child.kill('SIGTERM')
    const force = setTimeout(() => worker.child.kill('SIGKILL'), 2000)
    return worker.ended.finally(() => clearTimeout(force))
  }

  function runFile(worker, method, { project, file, environment }, config, invalidates) {
    const { child } = worker
    // What the program asks of vitest here, in the words vitest's own worker speaks (birpc: q asks, s answers).
    const answers = createMethodsRPC(project, { cacheFs: true })
    const say = (words) => tell(child, v8.serialize(words))
    const answer = async (bytes) => {
      const { t, i, m, a } = v8.deserialize(Buffer.from(bytes))
      if (t !== 'q') return
      try {
        const r = await answers[m](...a)
        if (i) say({ t: 's', i, r })
      } catch (e) {
        if (i) say({ t: 's', i, e })
        else throw e
      }
    }
    ctx.onCancel((reason) => say({ t: 'q', m: 'onCancel', a: [reason] }))
    return new Promise((done, fail) => {
      let isStuck = false
      const listens = () => setTimeout(() => { isStuck = true; child.kill('SIGKILL') }, SILENT_MS)
      let silence = listens()
      worker.hear = (message) => { clearTimeout(silence); silence = listens(); answer(message).catch(fail) }
      const onMessage = (message) => {
        if (!message?.__tinypool_worker_message__) return
        stop()
        if (process.env.TEST_POOL_SAYS) console.error(`${file}\t${message.left ?? 'nothing left'}\t${message.cost}`)
        if (message.error) fail(message.error)
        else done(message.left)
      }
      const onExit = (code, signal) => { stop(); fail(new Error(isStuck ? `${file} said nothing for ${SILENT_MS / 60_000} minutes: a test in it is stuck in a loop.` : `The program that ran ${file} ended by itself (${signal ?? `exit code ${code}`}).`)) }
      const stop = () => { clearTimeout(silence); child.off('message', onMessage); child.off('exit', onExit) }
      child.on('message', onMessage)
      child.on('exit', onExit)
      tell(child, { __tinypool_worker_message__: true, method, data: { pool: 'forks', worker: WORKER, config, files: [file], invalidates, environment, workerId: ++turn, projectName: project.getName(), providedContext: project.getProvidedContext() } })
    })
  }

  const runAll = (method) => async (specs, invalidates = []) => {
    const files = await Promise.all(specs.map(async (spec) => {
      const project = spec.project.workspaceProject ?? spec.project
      const environment = await environmentOf(spec.moduleId, project.config)
      return { project, file: spec.moduleId, environment, kind: JSON.stringify(environment) }
    }))
    const configs = new Map()
    const configOf = (project) => {
      if (!configs.has(project)) configs.set(project, { ...project.getSerializableConfig(), pool: 'forks' })
      return configs.get(project)
    }
    let isCancelled = false
    ctx.onCancel(() => { isCancelled = true })
    const errors = []
    async function slot() {
      let worker = null
      while (files.length && !isCancelled) {
        // In the order given (slowest first), but a program goes on with its own kind of page.
        const at = worker ? files.findIndex(({ kind }) => kind === worker.kind) : 0
        const [next] = files.splice(Math.max(at, 0), 1)
        if (worker && at < 0) { await end(worker); worker = null }
        if (worker && !worker.child.connected) worker = null
        worker ??= start(next.kind)
        ctx.state.clearFiles(next.project, [next.file])
        let left = 'it failed'
        try { left = await runFile(worker, method, next, configOf(next.project), invalidates) } catch (error) { errors.push(error) }
        if (left || alone) { await end(worker); worker = null }
      }
      if (worker) await end(worker)
    }
    await Promise.all(Array.from({ length: Math.min(most, files.length) }, slot))
    if (errors.length) throw new AggregateError(errors, 'Errors occurred while running tests. For more information, see serialized error.')
  }
  return {
    name: 'kept',
    runTests: runAll('run'),
    collectTests: runAll('collect'),
    close: () => Promise.all([...living].map(end)),
  }
}
