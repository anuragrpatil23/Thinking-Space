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

const { app, shell, safeStorage, dialog, BrowserWindow } = electron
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
for (const name of ['show', 'showInactive', 'focus', 'moveTop', 'maximize', 'restore', 'setFullScreen', 'setAlwaysOnTop']) BrowserWindow.prototype[name] = () => undefined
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

const refuse = (file, args) => {
  note('start a program', [file, ...(Array.isArray(args) ? args : [])].join(' '))
  return Object.assign(new Error(`spawn ${file} ENOENT`), { code: 'ENOENT', errno: -2, path: file })
}
const child = (error, done) => {
  const made = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), stdin: { write() {}, end() {}, on() {} }, pid: undefined, killed: false, kill() { return false }, unref() {} })
  made.on('error', () => undefined)
  setImmediate(() => { made.emit('error', error); made.emit('close', -2, null); done?.(error, '', '') })
  return made
}
const last = (args) => (typeof args[args.length - 1] === 'function' ? args[args.length - 1] : undefined)
const real = require('node:child_process')
const programs = {
  ...real,
  spawn: (file, ...args) => child(refuse(file, args[0])),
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
