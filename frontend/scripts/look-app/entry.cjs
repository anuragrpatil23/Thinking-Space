// What the hidden test copy starts instead of main (`npm run look:app`). It puts stand-ins in
// place and then loads the real main process, unchanged. It is never compiled or packaged: the
// shipped app starts build/src/index.js and knows nothing of this file, so there is no switch in
// it that could be turned from outside (docs/contracts/SECURITY.md).
//
// The walls (sandbox.mjs) are what keeps the computer safe. These stand-ins keep the copy unseen
// and make the refusals quiet and countable: `global.__lookApp.asked` lists what main asked for.
const Module = require('node:module')
const { EventEmitter } = require('node:events')
const path = require('node:path')
const electron = require('electron')

const room = process.env.LOOK_APP_ROOM
if (!room || !process.env.HOME?.startsWith(room)) { process.stderr.write('look:app: no room of its own\n'); process.exit(1) }

const asked = []
const note = (what, detail) => { asked.push(`${what}: ${String(detail ?? '').slice(0, 200)}`) }
global.__lookApp = { asked, windows: () => electron.BrowserWindow.getAllWindows().length }

const { app, shell, safeStorage, dialog, BrowserWindow, ipcMain } = electron
const home = path.join(room, 'home')
app.setPath('home', home)
app.setPath('appData', path.join(home, 'Library', 'Application Support'))
app.setPath('temp', path.join(room, 'tmp'))
app.setPath('downloads', path.join(home, 'Downloads'))

// Its socket would stand in the account's own temporary folder, beyond the walls.
app.requestSingleInstanceLock = () => true

// Unseen: no Dock icon, no window shown, no focus taken.
app.setActivationPolicy?.('prohibited')
app.focus = () => note('app.focus')
if (app.dock) for (const name of ['show', 'bounce', 'setIcon', 'setMenu', 'setBadge']) app.dock[name] = () => undefined
for (const name of ['showInactive', 'focus', 'moveTop', 'maximize', 'restore', 'setFullScreen', 'setAlwaysOnTop']) BrowserWindow.prototype[name] = () => undefined
electron.BrowserWindow.prototype.isVisible = () => true

// Nothing handed to the system.
shell.openExternal = async (url) => { note('shell.openExternal', url) }
shell.openPath = async (file) => { note('shell.openPath', file); return '' }
shell.showItemInFolder = (file) => note('shell.showItemInFolder', file)
shell.trashItem = async (file) => { note('shell.trashItem', file); throw new Error('look:app has no Trash') }
shell.beep = () => undefined
app.setAsDefaultProtocolClient = (scheme) => { note('app.setAsDefaultProtocolClient', scheme); return false }
app.setLoginItemSettings = () => note('app.setLoginItemSettings')
app.relaunch = () => note('app.relaunch')
dialog.showErrorBox = (title, text) => note('dialog.showErrorBox', `${title}: ${text}`)
for (const name of ['showMessageBox', 'showOpenDialog', 'showSaveDialog']) {
  dialog[name] = async (...args) => { note(`dialog.${name}`, JSON.stringify(args[args.length - 1])); return { response: 1, canceled: true, filePaths: [], checkboxChecked: false } }
  dialog[`${name}Sync`] = () => { note(`dialog.${name}Sync`); return name === 'showMessageBox' ? 1 : undefined }
}
// The Keychain: what is "encrypted" here is only wrapped, in the room, and holds nothing real.
safeStorage.isEncryptionAvailable = () => true
safeStorage.encryptString = (text) => Buffer.from(`look:${text}`)
safeStorage.decryptString = (bytes) => bytes.toString().replace(/^look:/, '')

// What `weigh` counts (weigh.mjs): when the start's steps came, every request the pages made of main,
// and every program main asked for. LOOK_APP_PROGRAM_MS and LOOK_APP_DISK_MS make this Mac as slow
// as an old one: how long a program takes to answer, and one file at a time from the disk.
const counts = global.__lookApp.counts = { startedAt: process.getCreationTime(), at: {}, ipc: {}, programs: 0, programsBeforeWindow: [], disk: {}, ran: {}, files: {}, net: {} }
const mark = (name) => { counts.at[name] ??= Date.now() - counts.startedAt }
app.once('ready', () => mark('ready'))
app.once('browser-window-created', (_event, win) => {
  mark('window')
  counts.programsBeforeWindow = asked.filter((line) => line.startsWith('start a program')).map((line) => line.slice(17, 90))
  win.webContents.once('dom-ready', () => mark('domReady'))
})
BrowserWindow.prototype.show = () => mark('shown')
// What main does by itself while nobody touches it (weigh's `rest`): each timer that ran, by the place that set it, and each file.
const plus = (list, key) => { list[key] = (list[key] ?? 0) + 1 }
const setBy = () => (new Error().stack ?? '').split('\n').slice(3).map((line) => line.trim().replace(/^at /, '').replace(/\/[^ ]*\/(build\/src|node_modules)\//, '')).filter((line) => !line.startsWith('node:') && !line.includes('(node:')).slice(0, 2).join(' < ')
for (const kind of ['setTimeout', 'setInterval']) {
  const realTimer = global[kind]
  global[kind] = Object.assign((job, ...rest) => { const key = `${kind} ${setBy()}`; return realTimer((...given) => { plus(counts.ran, key); return job(...given) }, ...rest) }, realTimer)
}
{
  const fs = require('node:fs')
  const short = (file) => String(file).replace(room, '').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '*')
  for (const [api, names] of [[fs, ['readFileSync', 'writeFileSync', 'readdirSync', 'statSync', 'openSync', 'readFile', 'readdir', 'stat']], [fs.promises, ['readFile', 'writeFile', 'readdir', 'stat', 'lstat', 'open']]]) {
    for (const name of names) { const realCall = api[name]; api[name] = Object.assign((file, ...rest) => { plus(counts.files, `${name} ${short(file)}`); return realCall.call(api, file, ...rest) }, realCall) }
  }
  const realFetch = global.fetch
  global.fetch = (url, ...rest) => { plus(counts.net, `main ${String(url?.url ?? url).slice(0, 120)}`); return realFetch(url, ...rest) }
  for (const name of ['request', 'fetch']) { const realCall = electron.net[name]; electron.net[name] = (...args) => { plus(counts.net, `main ${String(args[0]?.url ?? args[0]).slice(0, 120)}`); return realCall.apply(electron.net, args) } }
}
const handle = ipcMain.handle.bind(ipcMain)
/** When the first piece of a transcript was asked for and the last one given, in ms since the process began. */
/** The longest main was busy with one thing from then on. */
const delays = require('perf_hooks').monitorEventLoopDelay({ resolution: 5 })
const PIECES = 'nativeAiSessions:readPiece'
const timed = async (read) => { const now = () => Math.round(Date.now() - counts.startedAt); counts.pieces ??= { from: now(), to: 0, longestBlock: 0 }; if (counts.pieces.to === 0) delays.enable(); const piece = await read(); Object.assign(counts.pieces, { to: now(), longestBlock: Math.round(delays.max / 1e6) }); return piece }
ipcMain.handle = (channel, listener) => handle(channel, (...args) => { const name = channel === 'vault:walk' ? `${channel} ${args[2]} ${args[3] ?? ''}`.trim().slice(0, 60) : channel; counts.ipc[name] = (counts.ipc[name] ?? 0) + 1; if (channel === PIECES) return timed(() => listener(...args)); return listener(...args) })
const programMs = Number(process.env.LOOK_APP_PROGRAM_MS ?? 0)
const diskMs = Number(process.env.LOOK_APP_DISK_MS ?? 0)
if (diskMs) {
  const disk = require('node:fs/promises')
  const vault = path.join(room, 'vault')
  let last = Promise.resolve()
  for (const name of ['readFile', 'readdir', 'stat', 'lstat', 'open']) {
    const real = disk[name]
    disk[name] = (file, ...rest) => {
      if (!String(file).startsWith(vault)) return real(file, ...rest)
      counts.disk[name] = (counts.disk[name] ?? 0) + 1
      last = last.then(() => new Promise((done) => setTimeout(done, diskMs)))
      return last.then(() => real(file, ...rest))
    }
  }
}

const refuse = (file, args) => {
  counts.programs += 1
  note('start a program', [file, ...(Array.isArray(args) ? args : [])].join(' '))
  return Object.assign(new Error(`spawn ${file} ENOENT`), { code: 'ENOENT', errno: -2, path: file })
}
const child = (error, done) => {
  const made = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), stdin: { write() {}, end() {}, on() {} }, pid: undefined, killed: false, kill() { return false }, unref() {} })
  made.on('error', () => undefined)
  setTimeout(() => { made.emit('error', error); made.emit('close', -2, null); done?.(error, '', '') }, programMs)
  return made
}
/** A question to Claude Code that is still being answered: it goes on until main ends it, which it says on stderr, for main may be gone by then. */
const openQuestion = (file, args) => {
  note('ask Claude', [file, ...args].join(' '))
  const made = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), pid: undefined, killed: false, kill(signal) { process.stderr.write(`look-app: Claude ended ${signal}\n`); return true }, unref() {} })
  return made
}
const isQuestion = (file, args) => global.__lookApp.keepsAnswering === true && /claude$/.test(file) && Array.isArray(args) && args[0] === '-p' && !args.includes('/usage')
const last = (args) => (typeof args[args.length - 1] === 'function' ? args[args.length - 1] : undefined)
const real = require('node:child_process')
const programs = {
  ...real,
  spawn: (file, ...args) => (isQuestion(file, args[0]) ? openQuestion(file, args[0]) : child(refuse(file, args[0]))),
  execFile: (file, ...args) => child(refuse(file, args[0]), last(args)),
  exec: (line, ...args) => child(refuse(line), last(args)),
  fork: (file, ...args) => child(refuse(file, args[0])),
  spawnSync: (file, args) => ({ error: refuse(file, args), status: null, signal: null, stdout: '', stderr: '', output: [] }),
  execFileSync: (file, args) => { throw refuse(file, args) },
  execSync: (line) => { throw refuse(line) },
}
const quietUpdater = Object.assign(new EventEmitter(), { checkForUpdatesAndNotify: async () => { note('look for an update'); return null }, checkForUpdates: async () => null, quitAndInstall: () => undefined })
class QuietNotification extends EventEmitter { static isSupported() { return false } show() { note('notification') } close() {} }

const load = Module._load
const withStandIns = new Proxy(electron, { get: (target, key) => (key === 'Notification' ? QuietNotification : target[key]) })
Module._load = function (request, ...rest) {
  if (request === 'child_process' || request === 'node:child_process') return programs
  if (request === 'electron-updater') return { autoUpdater: quietUpdater }
  if (request === 'electron') return withStandIns
  return load.call(this, request, ...rest)
}

require(path.join(__dirname, 'build', 'src', 'index.js'))
