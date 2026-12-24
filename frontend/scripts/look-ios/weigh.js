// Runs before the app in a build made to be looked at (look-ios.mjs puts it into the built page, and no ship has it).
// It counts what is the same on a phone and in the Simulator: what the page asks of the shell and of its own
// database, and how long it could not answer a finger. The step `weigh` reads it, and begins the count anew.
(() => {
  let since = 0
  let asked = {}
  let database = {}
  let stood = []
  let frames = 0
  let timers = {}
  let list = []
  const add = (into, name, more) => {
    const one = (into[name] ??= { times: 0 })
    one.times++
    for (const [key, value] of Object.entries(more ?? {})) one[key] = (one[key] ?? 0) + value
  }
  const sizeOf = (value) => { try { return JSON.stringify(value)?.length ?? 0 } catch { return 0 } }

  const shell = window.Capacitor
  const ask = shell?.nativePromise
  if (ask) shell.nativePromise = (plugin, method, options) => {
    if (options?.root === 'look') return ask(plugin, method, options)
    const at = performance.now()
    const answer = ask(plugin, method, options)
    const name = `${plugin}.${method}`
    const out = sizeOf(options)
    if (list.length < 4000) list.push([Math.round(at), name, options?.path ?? options?.newPath ?? ''])
    const end = (value) => { if (method === 'walk') list.push([Math.round(performance.now()), `${name} came`, '']); add(asked, name, { ms: Math.round(performance.now() - at), out, in: sizeOf(value) }) }
    answer.then(end, () => end(null))
    return answer
  }

  for (const [kind, methods] of [[IDBObjectStore, ['get', 'getAll', 'getAllKeys', 'put', 'add', 'delete', 'clear', 'openCursor', 'openKeyCursor', 'count', 'getKey']], [IDBIndex, ['get', 'getAll', 'getAllKeys', 'openCursor', 'openKeyCursor', 'count', 'getKey']]]) {
    for (const method of methods) {
      const real = kind.prototype[method]
      kind.prototype[method] = function (...given) {
        const store = this instanceof IDBIndex ? `${this.objectStore.name}.${this.name}` : this.name
        const name = `${store} ${method}`
        add(database, name)
        const request = real.apply(this, given)
        if (!method.startsWith('getAll')) return request
        const at = Math.round(performance.now())
        request.addEventListener('success', () => {
          const came = Math.round(performance.now())
          const { length } = request.result
          database[name] ??= { times: 0 }
          database[name].rows = (database[name].rows ?? 0) + length
          if (length > 100) list.push([at, name, `${length} rows, came at ${came}, unpacked by ${Math.round(performance.now())}`])
        })
        return request
      }
    }
  }

  const whose = () => (new Error().stack ?? '').split('\n').slice(2, 6).map((line) => line.replace(/capacitor:\/\/localhost\//, '')).join(' < ')

  // What the page does with the news that it is seen again, by who listens.
  for (const target of [window, document]) {
    const real = target.addEventListener
    target.addEventListener = function (name, act, ...given) {
      if (!['visibilitychange', 'focus', 'pageshow', 'resume'].includes(name) || typeof act !== 'function') return real.call(this, name, act, ...given)
      const from = whose()
      return real.call(this, name, function (event) {
        const at = performance.now()
        const answer = act.call(this, event)
        const ms = Math.round(performance.now() - at)
        if (document.visibilityState === 'visible') list.push([Math.round(at), `${name} heard`, `${ms} ms ${from}`])
        return answer
      }, ...given)
    }
  }

  // Who set a timer that fires while nothing is touched.
  for (const kind of ['setTimeout', 'setInterval']) {
    const real = window[kind].bind(window)
    window[kind] = (act, ms, ...given) => {
      if (typeof act !== 'function') return real(act, ms, ...given)
      const from = kind === 'setInterval' || ms >= 50 ? whose() : ''
      return real((...now) => { if (from) add(timers, `${kind} ${ms} ${from}`); act(...now) }, ms, ...given)
    }
    if (kind === 'setInterval') {
      let last = performance.now()
      real(() => {
        const now = performance.now()
        if (now - last > 26 && document.visibilityState === 'visible') stood.push([Math.round(last), Math.round(now - last - 10)])
        last = now
      }, 10)
      document.addEventListener('visibilitychange', () => { last = performance.now() })
    }
  }
  const nextFrame = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (act) => nextFrame((at) => { frames++; act(at) })

  window.__ltmWeigh = () => {
    const now = Math.round(performance.now())
    const said = {
      from: since, to: now, frames,
      paint: performance.getEntriesByType('paint').map((one) => [one.name, Math.round(one.startTime)]),
      loaded: performance.getEntriesByType('resource').filter((one) => one.startTime >= since).map((one) => [Math.round(one.startTime), one.name.replace(/^capacitor:\/\/localhost\//, '')]),
      stoodMs: stood.reduce((sum, [, ms]) => sum + ms, 0),
      longest: [...stood].sort((a, b) => b[1] - a[1]).slice(0, 25),
      asked, database, timers, list,
      nodes: document.getElementsByTagName('*').length,
      moving: document.getAnimations().filter((one) => one.playState === 'running').length,
      layers: [...document.querySelectorAll('*')].filter((el) => getComputedStyle(el).willChange !== 'auto').length,
    }
    since = now; asked = {}; database = {}; stood = []; frames = 0; timers = {}; list = []
    return said
  }
})()
