#!/usr/bin/env node
// The real iPhone or iPad app in the Simulator, driven by a finger from outside. Only when the
// person asks for it: a page's layout is looked at with `npm run look -- --phone`.
// (docs/workflows/look-in-the-iphone-simulator.md: the steps, and what is checked)
//
//   npm run look:ios -- --build [--ipad] [page@step@step ...]
//     --build       build the app first (after any change); without it the last build is used
//     --build-shell only the Swift part, on the web part built last: a minute less
//     --ipad        an iPad; --os 26.5 another system; --device NAME another device
//     --dark        the app in dark; --landscape; --text SIZE (accessibility-large …)
//     --contrast    "Increase contrast" is on; --solid  "Reduce transparency" is on
//     --keys        a real keyboard is connected: none on the screen
//     --set key=value   a setting in the app's web storage, as often as needed
//     --vault small|full|empty   (full without it), --add-files FILE.json
//     --out DIR     where the pictures go; --sheet also puts 8 small ones on one sheet
//     --keep        leave the Simulator on for the next run, and the app's data in it
//     --all         say small targets and small text too, not only what is broken
//
// It says what is wrong and nothing of what is right. The Simulator's window never opens.
import { execFileSync, spawnSync } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { spawn } from 'node:child_process'
import { makeFixtureVault } from '../look/fixtureVault.mjs'
import { makeFullVault } from '../look/fullVault.mjs'
import { addedFiles, routeSteps } from '../look/steps.mjs'
import { madeUpBook } from './madeUpBook.mjs'
import { sheets } from './sheets.mjs'

const HERE = resolve(new URL('.', import.meta.url).pathname)
const FRONTEND = resolve(HERE, '../..')
const BUILT = join(FRONTEND, '.cache/look-ios')
const APP = join(BUILT, 'app/Build/Products/Debug-iphonesimulator/App.app')
const FINGER = join(BUILT, 'finger/Build/Products')
/** What a build writes over, and git keeps: put back as it was. */
const PUT_BACK = ['ios/App/CapApp-SPM/Package.swift', 'src/data/aiModelPrices.json'].map((path) => join(FRONTEND, path))
const EXAMPLES = ['example-interviews', 'example-asked-for', 'example-past-papers', 'starter-reading-list', 'starter-daily-log', 'starter-plants', 'starter-weather', 'starter-statements', 'starter-laptops', 'starter-kit-gallery']

function parseArgs(argv) {
  const opts = { pages: [], set: {}, vault: 'full', os: '27.0' }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (['--build', '--build-shell', '--ipad', '--dark', '--contrast', '--solid', '--landscape', '--sheet', '--keep', '--all', '--keys'].includes(a)) opts[a.slice(2)] = true
    else if (['--os', '--device', '--text', '--vault', '--out', '--add-files'].includes(a)) opts[a.slice(2)] = argv[++i]
    else if (a === '--set') { const [, key, value] = /^([^=]+)=([\s\S]*)$/.exec(argv[++i]); opts.set[key] = value }
    else if (a.startsWith('--')) throw new Error(`no such option: ${a}`)
    else opts.pages.push(a)
  }
  if (!opts.pages.length) opts.pages = ['']
  opts.device ??= opts.ipad ? 'iPad Pro 13-inch (M5)' : opts.os === '27.0' ? 'iPhone 18 Pro' : 'iPhone 17 Pro'
  return opts
}

/** Runs it with everything it says in a file; of a failure only the errors come back, also where it is `ok` to go on. */
function run(name, command, args, { cwd = FRONTEND, env, ok = () => false } = {}) {
  mkdirSync(BUILT, { recursive: true })
  const log = join(BUILT, `${name}.log`)
  return new Promise((done, failed) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env } })
    const file = createWriteStream(log)
    child.stdout.pipe(file)
    child.stderr.pipe(file)
    child.on('close', (code) => {
      if (code === 0) return done([])
      const errors = [...new Set(readFileSync(log, 'utf8').split('\n').filter((line) => /error:|error TS|\bError:|XCTAssert|failed -/i.test(line)))].slice(0, 8)
      if (ok()) return done(errors.length ? errors : [`ended with ${code}`])
      failed(new Error(`${name} failed (${log})\n  ${errors.join('\n  ')}`))
    })
  })
}

const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

async function build(shellOnly) {
  const kept = PUT_BACK.map((path) => [path, readFileSync(path)])
  try {
    if (!shellOnly) await run('web', 'npm', ['run', 'build:ios'], { env: { PRICES_CHECK: 'off', VITE_LTM_LOOK_START: '1' } })
    const page = join(FRONTEND, 'ios/App/App/public/index.html')
    const html = readFileSync(page, 'utf8')
    writeFileSync(join(dirname(page), 'look-weigh.js'), readFileSync(join(HERE, 'weigh.js')))
    if (!html.includes('look-weigh.js')) writeFileSync(page, html.replace('<head>', '<head><script src="./look-weigh.js"></script>'))
    await run('app', 'xcodebuild', ['-project', 'ios/App/App.xcodeproj', '-scheme', 'App', '-configuration', 'Debug', '-sdk', 'iphonesimulator', '-destination', 'generic/platform=iOS Simulator', '-derivedDataPath', join(BUILT, 'app'), 'ONLY_ACTIVE_ARCH=NO', 'ARCHS=arm64', 'CODE_SIGNING_ALLOWED=NO', 'build'])
  } finally {
    for (const [path, text] of kept) writeFileSync(path, text)
  }
}

/** The finger is built again only when its own file is newer. */
async function finger() {
  const made = () => existsSync(FINGER) && readdirSync(FINGER).find((name) => name.endsWith('.xctestrun'))
  const source = join(HERE, 'LookUITests.swift')
  if (!made() || statSync(join(FINGER, made())).mtimeMs < statSync(source).mtimeMs) {
    rmSync(FINGER, { recursive: true, force: true })
    await run('finger', 'xcodebuild', ['-project', join(HERE, 'LookIOS.xcodeproj'), '-scheme', 'LookIOS', '-destination', 'generic/platform=iOS Simulator', '-derivedDataPath', join(BUILT, 'finger'), 'build-for-testing'])
  }
  return join(FINGER, made())
}

function deviceId({ device, os }) {
  const all = JSON.parse(simctl('list', 'devices', 'available', '-j')).devices
  const on = Object.values(all).flat().filter((one) => one.state === 'Booted')
  const id = (all[`com.apple.CoreSimulator.SimRuntime.iOS-${os.replace('.', '-')}`] ?? []).find((one) => one.name === device)?.udid
  if (!id) throw new Error(`no "${device}" on iOS ${os}`)
  if (on.some((one) => one.udid !== id)) throw new Error(`another Simulator is on (${on.map((one) => one.name).join(', ')}): one at a time on this Mac`)
  return { id, on: on.length > 0 }
}

async function vaultFiles(opts) {
  const made = opts.vault === 'empty' ? [] : opts.vault === 'full' ? [...makeFullVault(Date.now()), await madeUpBook()] : makeFixtureVault(opts.vault)
  return [...made, ...(opts['add-files'] ? addedFiles(resolve(opts['add-files'])) : [])]
}

function writeVault(folder, files) {
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  for (const file of files) {
    const path = join(folder, file.path)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, file.base64 ? Buffer.from(file.base64, 'base64') : file.text)
    if (file.at) utimesSync(path, file.at / 1000, file.at / 1000)
  }
}

/** What is wrong with one picture, in a few words each. */
function wrongWith(line, opts) {
  const said = []
  if (line.failed) return [`"${line.step}" failed: ${line.failed}`]
  if (Math.abs(line.strip ?? 0) > 12) said.push(`the strip behind the clock is ${Math.abs(line.strip)} ${line.strip > 0 ? 'lighter' : 'darker'} than the page`)
  const safe = parseFloat(line.safeTop) || 0
  const atTop = !line.scrolled?.some((one) => one.top > 0)
  if (line.titleTop !== null && line.titleTop < safe && atTop) said.push(`"${line.title}" stands at ${line.titleTop}, under the clock (${safe}), with nothing scrolled`)
  if (line.windowTop || line.windowLeft || line.viewTop) said.push(`the whole window is moved: ${line.windowLeft},${line.windowTop}, view ${line.viewTop}`)
  if (line.wide > 1) said.push(`${line.wide} wider than the screen`)
  for (const one of line.scrolled ?? []) if (one.left && /main|shell|html|body/.test(one.name)) said.push(`${one.name} is pushed ${one.left} sideways`)
  for (const kind of ['underKeyboard', 'pastEdge', ...(opts.all ? ['small', 'tinyText', 'faint'] : [])]) {
    const found = line.audit?.[kind] ?? []
    if (found.length) said.push(`${kind}: ${found.slice(0, opts.all ? 12 : 4).join(' | ')}${found.length > 4 ? ` (${found.length})` : ''}`)
  }
  // An iPad window as narrow as a phone keeps its pages clear of the bar as well.
  const narrowPad = line.safeTop === `calc(${line.systemTop} + 64px)`
  if (line.safeTop !== line.systemTop && !narrowPad) said.push(`the page keeps ${line.safeTop} clear of the clock, the system says ${line.systemTop}`)
  if (line.mode && !narrowPad && safe < 20 && line.height > line.width) said.push(`the safe area at the top is ${line.safeTop}`)
  // One line for a move, however many frames it took. Home's own movement follows the finger.
  const moved = (line.shifts ?? []).filter((one) => one.title !== 'Welcome' || one.safe.split('>')[0] !== one.safe.split('>')[1])
  if (moved.length) {
    const [first, last] = [moved[0], moved.at(-1)]
    said.push(`"${first.title}" moved by itself, ${first.from} to ${last.to}, ${first.at} to ${last.at} ms after loading (safe ${first.safe}, system ${first.system}, window ${last.window}, view ${last.view})`)
  }
  return said
}

async function look(opts) {
  const building = opts.build || opts['build-shell']
  const [testRun] = await Promise.all([finger(), building && build(!opts.build)])
  if (!existsSync(APP)) throw new Error('nothing built yet: --build')
  const out = resolve(opts.out ?? join(tmpdir(), 'thinking-space-look-ios', new Date().toISOString().replace(/[:.]/g, '-')))
  mkdirSync(out, { recursive: true })
  rmSync(join(out, 'steps.jsonl'), { force: true })
  const { id, on } = deviceId(opts)
  try {
    if (!on) { simctl('boot', id); simctl('bootstatus', id) }
    simctl('status_bar', id, 'override', '--time', '9:41', '--batteryLevel', '80')
    simctl('ui', id, 'appearance', 'light')
    simctl('ui', id, 'content_size', opts.text ?? 'large')
    simctl('ui', id, 'increase_contrast', opts.contrast ? 'enabled' : 'disabled')
    simctl('spawn', id, 'defaults', 'write', 'com.apple.Accessibility', 'EnhancedBackgroundContrastEnabled', '-bool', opts.solid ? 'true' : 'false')
    // iOS's own "Speed up your typing" lies over the keyboard the first time a device types.
    simctl('spawn', id, 'defaults', 'write', 'com.apple.keyboard.preferences', 'DidShowContinuousPathIntroduction', '-bool', 'true')
    // A `key:` step is a keyboard on a cable to iOS: it keeps its own one down from then on, in later runs too.
    simctl('spawn', id, 'defaults', 'write', 'com.apple.keyboard.preferences', 'AutomaticMinimizationEnabled', '-bool', opts.keys ? 'true' : 'false')
    const bundleId = execFileSync('plutil', ['-extract', 'CFBundleIdentifier', 'raw', join(APP, 'Info.plist')], { encoding: 'utf8' }).trim()
    if (!on || building) spawnSync('xcrun', ['simctl', 'uninstall', id, bundleId])
    simctl('install', id, APP)
    const documents = join(simctl('get_app_container', id, bundleId, 'data').trim(), 'Documents')
    writeVault(join(documents, 'LookVault'), await vaultFiles(opts))
    const settings = { 'ltm-vault-root': 'LookVault', 'ltm-app-color-mode': opts.dark ? 'dark' : 'light', 'ltm-example-tabs-shown': JSON.stringify(EXAMPLES), ...opts.set }
    const pages = opts.pages.map((one, at) => { const { path, steps, name } = routeSteps(one); return { route: `/${path.replace(/^\//, '')}`, steps, name: `${String(at + 1).padStart(2, '0')}-${name.slice(0, 50)}` } })
    const plan = join(out, 'plan.json')
    writeFileSync(plan, JSON.stringify({ bundleId, out, documents, settings, landscape: !!opts.landscape, pages }))
    const list = join(out, 'steps.jsonl')
    const stopped = await run('look', 'xcodebuild', ['test-without-building', '-collect-test-diagnostics', 'never', '-xctestrun', testRun, '-destination', `id=${id}`, '-resultBundlePath', join(out, 'result.xcresult')], { env: { TEST_RUNNER_LOOK_PLAN: plan }, ok: () => existsSync(list) })
    rmSync(join(out, 'result.xcresult'), { recursive: true, force: true })
    const lines = readFileSync(list, 'utf8').trim().split('\n').map((line) => JSON.parse(line))
    let wrong = 0
    for (const line of lines) {
      const said = wrongWith(line, opts)
      if (!said.length) continue
      wrong++
      console.log(`${line.picture}  ${line.route ?? ''}\n    ${said.join('\n    ')}`)
    }
    const made = opts.sheet ? await sheets(out, lines.map((line) => line.picture)) : []
    console.log(`${lines.length} pictures in ${out}, ${wrong ? `${wrong} with something wrong` : stopped.length ? 'nothing wrong measured in them' : 'nothing wrong measured'}${made.length ? `; sheets: ${made.join(', ')}` : ''}`)
    // Not every page was walked, whatever the pictures there are look like.
    if (stopped.length) console.log(`the walk FAILED, after ${lines.length} pictures of ${pages.reduce((sum, page) => sum + 1 + page.steps.length, 0)} (${join(BUILT, 'look.log')}):\n    ${stopped.join('\n    ')}`)
    if (stopped.length || lines.some((line) => line.failed)) process.exitCode = 1
  } finally {
    if (!opts.keep) spawnSync('xcrun', ['simctl', 'shutdown', id])
  }
}

try {
  await look(parseArgs(process.argv.slice(2)))
} catch (error) {
  console.error(String(error?.message ?? error))
  process.exitCode = 2
}
