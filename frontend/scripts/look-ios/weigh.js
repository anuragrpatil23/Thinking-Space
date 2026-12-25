// Runs before the app in a build made to be looked at (look-ios.mjs puts it into the built page, and no ship has it).
// It counts what is the same on a phone and in the Simulator: what the page asks of the shell and of its own
// database, and how long it could not answer a finger. The step `weigh` reads it, and begins the count anew.
/** What the page does with the news that it is seen again, by who listens. */
function lookHearsReturns(list, whose) {
  for (const target of [window, document]) {
    const real = target.addEventListener
    const realRemove = target.removeEventListener
    // What was handed on for each listener, so that taking it away does: a page that was closed kept answering here.
    const handedOn = new Map()
    target.addEventListener = function (name, act, ...given) {
      if (!['visibilitychange', 'focus', 'pageshow', 'resume'].includes(name) || typeof act !== 'function') return real.call(this, name, act, ...given)
      const from = whose()
      const byAct = handedOn.get(name) ?? new Map()
      handedOn.set(name, byAct)
      const heard = byAct.get(act) ?? function (event) {
        const at = performance.now()
        const answer = act.call(this, event)
        const ms = Math.round(performance.now() - at)
        if (document.visibilityState === 'visible') list.push([Math.round(at), `${name} heard`, `${ms} ms ${from}`])
        return answer
      }
      byAct.set(act, heard)
      return real.call(this, name, heard, ...given)
    }
    target.removeEventListener = function (name, act, ...given) {
      return realRemove.call(this, name, handedOn.get(name)?.get(act) ?? act, ...given)
    }
  }
}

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
    // `--set look-slow-ms=150`: every answer about a file comes that much later, as from a folder iCloud is still bringing.
    const late = /file|vault/i.test(plugin) ? Number(localStorage.getItem('look-slow-ms')) : 0
    const answer = late > 0 ? new Promise((done) => setTimeout(done, late)).then(() => ask(plugin, method, options)) : ask(plugin, method, options)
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

  lookHearsReturns(list, whose)

  // From a press to the page it opens to the place that takes typing.
  addEventListener('hashchange', () => list.push([Math.round(performance.now()), 'address', location.hash]))
  document.addEventListener('focusin', ({ target }) => list.push([Math.round(performance.now()), 'focus', target.getAttribute?.('aria-label') ?? target.tagName]))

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

  // `--set 'look-css=.ltm-home-scene{display:none}'`: to find what holds the memory, take one thing away and measure again.
  const style = localStorage.getItem('look-css')
  if (style) document.addEventListener('DOMContentLoaded', () => { document.head.append(Object.assign(document.createElement('style'), { textContent: style })) })

  // WebKit gives no resource entries for the app's own files: the links a page asks for ahead of an import are the same list.
  const linked = [...document.querySelectorAll('link[href]')].map((one) => [0, one.getAttribute('href')])
  new MutationObserver((changes) => {
    for (const node of changes.flatMap((one) => [...one.addedNodes])) if (node.tagName === 'LINK' && node.href) linked.push([Math.round(performance.now()), node.href])
  }).observe(document, { childList: true, subtree: true })

  // What the system may keep a picture of its own for, the largest first: a whole screen is some 12 MB, twice or three times.
  const layers = () => [...document.querySelectorAll('*')].flatMap((el) => {
    const style = getComputedStyle(el)
    const why = [
      style.willChange !== 'auto' && `will-change ${style.willChange}`,
      style.transform.startsWith('matrix3d') && '3d',
      ['fixed', 'sticky'].includes(style.position) && style.position,
      /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight && 'scrolls',
      (style.backdropFilter ?? 'none') !== 'none' && 'backdrop',
      style.backfaceVisibility === 'hidden' && 'backface',
      el.tagName === 'CANVAS' && `canvas ${el.width}x${el.height}`,
      style.mixBlendMode !== 'normal' && style.mixBlendMode,
      el.getAnimations().length > 0 && `animation ${el.getAnimations().map((one) => `${one.animationName ?? one.transitionProperty} ${one.playState}`)}`,
    ].filter(Boolean)
    const { width, height } = el.getBoundingClientRect()
    return why.length > 0 && width * height > 0 && style.display !== 'none' ? [[Math.round(width), Math.round(height), `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).slice(0, 90)}`, why.join(', ')]] : []
  }).sort((a, b) => b[0] * b[1] - a[0] * a[1]).slice(0, 40)

  window.__ltmWeigh = () => {
    const now = Math.round(performance.now())
    const said = {
      from: since, to: now, frames,
      paint: performance.getEntriesByType('paint').map((one) => [one.name, Math.round(one.startTime)]),
      loaded: linked.filter(([at]) => at >= since).map(([at, name]) => [at, name.replace(/^capacitor:\/\/localhost\//, '')]),
      stoodMs: stood.reduce((sum, [, ms]) => sum + ms, 0),
      longest: [...stood].sort((a, b) => b[1] - a[1]).slice(0, 25),
      asked, database, timers, list,
      nodes: document.getElementsByTagName('*').length,
      moving: document.getAnimations().filter((one) => one.playState === 'running').length,
      layers: layers(),
    }
    since = now; asked = {}; database = {}; stood = []; frames = 0; timers = {}; list = []
    return said
  }
})()
