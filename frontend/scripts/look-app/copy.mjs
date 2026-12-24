// The hidden test copy itself: an Electron of its own with no Dock icon, the real main process
// and pages, and a room of its own (home, data, vault) under /private/tmp that goes when it ends.
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { _electron } from 'playwright-core'
import { proveWalls, sandboxProfile } from './sandbox.mjs'
import { makeFixtureVault } from '../look/fixtureVault.mjs'

export const FRONTEND = realpathSync(resolve(new URL('../..', import.meta.url).pathname))
const ELECTRON = join(FRONTEND, 'electron')
export const CACHE = join(FRONTEND, '.cache', 'look-app')
const run = (file, args, options = {}) => execFileSync(file, args, { stdio: 'pipe', ...options })
const clone = (from, to) => run('/bin/cp', ['-cR', from, to])

/** Electron, copied once per version and told it is no app of the Dock. node_modules is never touched. */
export function electronCopy() {
  const dist = realpathSync(join(ELECTRON, 'node_modules', 'electron', 'dist'))
  const version = readFileSync(join(dist, 'version'), 'utf8').trim()
  const bundle = join(CACHE, `Look-${version}.app`)
  const binary = join(bundle, 'Contents', 'MacOS', 'Electron')
  if (existsSync(binary)) return { bundle, binary }
  mkdirSync(CACHE, { recursive: true })
  const half = `${bundle}.${process.pid}`
  clone(join(dist, 'Electron.app'), half)
  const plist = join(half, 'Contents', 'Info.plist')
  for (const [key, type, value] of [['LSUIElement', '-bool', 'YES'], ['CFBundleIdentifier', '-string', 'local.thinking-space.look-app'], ['CFBundleName', '-string', 'Look'], ['CFBundleDisplayName', '-string', 'Look']]) run('/usr/bin/plutil', ['-replace', key, type, value, plist])
  spawnSync('/usr/bin/plutil', ['-remove', 'CFBundleURLTypes', plist])
  spawnSync('/usr/bin/plutil', ['-remove', 'CFBundleDocumentTypes', plist])
  run('/usr/bin/codesign', ['--force', '--sign', '-', half])
  renameSync(half, bundle)
  return { bundle, binary }
}

/** Main and preload as they are now, and the pages unless `--pages kept` says the last ones will do. */
export function buildApp({ keepPages }) {
  const started = Date.now()
  mkdirSync(CACHE, { recursive: true })
  rmSync(join(CACHE, 'build'), { recursive: true, force: true })
  const tsc = createRequire(join(ELECTRON, 'package.json')).resolve('typescript/bin/tsc')
  run(process.execPath, [tsc, '--outDir', join(CACHE, 'build')], { cwd: ELECTRON, stdio: 'inherit' })
  const pages = join(CACHE, 'pages')
  if (!keepPages || !existsSync(join(pages, 'index.html'))) {
    run('npm', ['run', '-s', 'sync:excalidraw-fonts'], { cwd: FRONTEND })
    run('npx', ['vite', 'build', '--logLevel', 'error', '--logLevel', 'error', '--outDir', pages, '--emptyOutDir'], { cwd: FRONTEND, env: { ...process.env, BUILD_TARGET: 'electron' }, stdio: 'inherit', timeout: 300_000 })
  }
  console.log(`built in ${Math.round((Date.now() - started) / 1000)} s`)
}

/** A start that takes too long fails its own call and, inside playwright, three promises nobody waits for: those would
 *  end the whole run without a word about where it was. Anything else nobody waits for still ends it. */
let isCatching = false
function catchSecondErrors() {
  if (isCatching) return
  isCatching = true
  process.on('unhandledRejection', (error) => { if (error?.name !== 'TimeoutError') throw error })
}

/** The name of the app in front. */
const front = () => { try { return /"([^"]+)"/.exec(run('/usr/bin/lsappinfo', ['info', run('/usr/bin/lsappinfo', ['front']).toString().trim()]).toString())?.[1] ?? '' } catch { return '' } }

/** Where a new room goes. One that starts from a kept room goes to the same place, when that is free: what the app
 *  remembered there (Home's cards, the last visit's AI activity) is remembered for that vault's path. */
function placeOf(from) {
  if (from) try {
    const { vaultRoot } = JSON.parse(readFileSync(join(from, 'home', 'Library', 'Application Support', 'thinking-space', 'state', 'vault-root.json'), 'utf8'))
    const place = dirname(vaultRoot)
    if (/^\/private\/tmp\/ts-look-app-\w+$/.test(place)) { mkdirSync(place); return place }
  } catch { /* somebody else is there now */ }
  return mkdtempSync('/private/tmp/ts-look-app-')
}

/** A room with a made-up vault (`size`: fixtureVault.mjs), ready to be opened, closed and opened again.
 *  `from`: a folder `keep` filled, to start where that room ended instead of with a bare vault. */
export function makeRoom({ files = [], size = 'small', env: more = {}, from = null } = {}) {
  const { bundle, binary } = electronCopy()
  const room = placeOf(from)
  chmodSync(room, 0o700)
  const home = join(room, 'home')
  const vault = join(room, 'vault')
  const data = join(home, 'Library', 'Application Support', 'thinking-space')
  const appDir = join(room, 'app')
  for (const folder of [join(data, 'state'), join(home, 'Downloads'), join(room, 'tmp'), appDir, vault]) mkdirSync(folder, { recursive: true })
  const { version } = JSON.parse(readFileSync(join(ELECTRON, 'package.json'), 'utf8'))
  writeFileSync(join(appDir, 'package.json'), JSON.stringify({ name: 'thinking-space', version, main: 'entry.cjs' }))
  cpSync(join(FRONTEND, 'scripts', 'look-app', 'entry.cjs'), join(appDir, 'entry.cjs'))
  clone(join(CACHE, 'build'), join(appDir, 'build'))
  clone(join(CACHE, 'pages'), join(appDir, 'app'))
  clone(join(ELECTRON, 'assets'), join(appDir, 'assets'))
  // Where main looks for the scheduler and the command line tool it installs (into the room's home).
  clone(join(ELECTRON, 'resources'), join(appDir, 'resources'))
  const modules = realpathSync(join(ELECTRON, 'node_modules'))
  symlinkSync(modules, join(appDir, 'node_modules'))
  if (from) {
    // What an earlier room left: files keep their times, so the app finds its index in step.
    run('/bin/cp', ['-cRp', `${join(from, 'home')}/.`, home])
    run('/bin/cp', ['-cRp', `${join(from, 'vault')}/.`, vault])
  }
  for (const file of [...(from ? [] : makeFixtureVault(size)), ...files]) {
    mkdirSync(dirname(join(vault, file.path)), { recursive: true })
    writeFileSync(join(vault, file.path), file.base64 ? Buffer.from(file.base64, 'base64') : file.text ?? '')
  }
  writeFileSync(join(data, 'state', 'vault-root.json'), JSON.stringify({ vaultRoot: vault }))

  const profile = join(room, 'walls.sb')
  writeFileSync(profile, sandboxProfile({ room, copy: bundle, readable: [modules] }))
  const starter = join(room, 'start.sh')
  // Chromium cannot put its own sandbox inside this one, so --no-sandbox: the walls hold instead.
  writeFileSync(starter, `#!/bin/sh\nexec /usr/bin/sandbox-exec -f '${profile}' '${binary}' "$@"\n`, { mode: 0o700 })
  // Nothing of the person's own environment: no keys, no paths, no tokens.
  const env = { HOME: home, CFFIXED_USER_HOME: home, TMPDIR: join(room, 'tmp'), PATH: '/usr/bin:/bin', LANG: 'en_US.UTF-8', USER: 'look', LOGNAME: 'look', LOOK_APP_ROOM: room, ELECTRON_IS_DEV: '0', ELECTRON_DISABLE_SECURITY_WARNINGS: '1', ...more }
  console.log(`walls tried and shut: ${proveWalls({ profile, binary, room, env }).join(', ')}`)

  const started = new Set()
  const frontApp = front()
  const frontSeen = new Set()
  const watch = setInterval(() => frontSeen.add(front()), 1000)
  const own = () => spawnSync('/usr/bin/pgrep', ['-f', room], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean).map(Number).filter((pid) => pid !== process.pid)
  const killAll = () => { for (const pid of [...started, ...own()]) { try { process.kill(pid, 'SIGKILL') } catch { /* gone */ } } }

  return {
    room, vault, home,
    /** `flags`: Chromium's own switches, to try what one of them would change. */
    async open(flags = [], timeout = 20_000) {
      catchSecondErrors()
      const app = await _electron.launch({
        executablePath: starter,
        args: [appDir, '--no-sandbox', '--use-mock-keychain', '--mute-audio', '--disable-background-networking', '--disable-component-update', ...flags],
        env, cwd: room, timeout,
      })
      started.add(app.process().pid)
      const log = []
      app.process().stdout?.on('data', (chunk) => log.push(String(chunk)))
      app.process().stderr?.on('data', (chunk) => log.push(String(chunk)))
      return { app, log }
    },
    /** Put the home and the vault aside for later rooms. Only while the app is closed. */
    keep(folder) {
      const half = `${folder}.${process.pid}`
      mkdirSync(half, { recursive: true })
      run('/bin/cp', ['-cRp', home, vault, half])
      rmSync(folder, { recursive: true, force: true })
      renameSync(half, folder)
    },
    /** The copy's own processes and nothing else's. */
    pids: own,
    front: () => ({ before: frontApp, during: [...frontSeen] }),
    left: own,
    end() { clearInterval(watch); killAll(); rmSync(room, { recursive: true, force: true }) },
    killAll,
  }
}
