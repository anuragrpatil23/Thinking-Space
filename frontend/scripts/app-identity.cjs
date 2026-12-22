#!/usr/bin/env node
// This copy's own name and icon. Thinking Space is built from source on each person's machine, so each copy
// can carry its own; `app-identity.json` in the person's private repository says what they are, and every
// build reads it here. No file: everything is "Thinking Space", as shipped. The format, and what is free to
// change and what never is: docs/reference/APP-IDENTITY.md.
//
//   node scripts/app-identity.cjs            say what this copy is called
//   node scripts/app-identity.cjs --init     a new person's copy: give it a bundle id of its own, once
//   node scripts/app-identity.cjs --shell    the same as shell variables, for the ship scripts
//   node scripts/app-identity.cjs --ios      write the two git-ignored files the Xcode project reads
//   node scripts/app-identity.cjs --record   after a ship: remember the bundle id this Mac now has

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { randomBytes } = require('node:crypto')
const { execFileSync } = require('node:child_process')

const FRONTEND = path.resolve(__dirname, '..')
const PLATFORM_NAME = 'Thinking Space'
const PLATFORM_BUNDLE_ID = 'com.anurag.thinking-space'
const FILE_NAME = 'app-identity.json'
/** The private repositories a checkout may have, a person's own first. */
const PRIVATE_FOLDERS = ['my-tabs', 'thinkingspace-personal'].map(name => path.join('src/personal_extension', name))
const KNOWN_KEYS = ['name', 'shortName', 'icon', 'bundleId']

const recordPath = (home = os.homedir()) => path.join(home, '.thinking-space', FILE_NAME)

/** A name becomes a file name, a plist value and an Xcode setting, so what would break one of those is refused. */
function checkName(value, key, longest) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`"${key}" must be a name`)
  const name = value.trim()
  if (name.length > longest) throw new Error(`"${key}" is longer than ${longest} characters`)
  // eslint-disable-next-line no-control-regex
  if (/[/\\:*?"<>|$`\u0000-\u001f\u007f]/.test(name)) throw new Error(`"${key}" cannot contain any of / \\ : * ? " < > | $ \` or a line break`)
  if (/^[.\-#]|\.$|\.app$/i.test(name)) throw new Error(`"${key}" cannot start with a dot, dash or #, or end with a dot or .app`)
  return name
}

function pngSize(file) {
  const head = Buffer.alloc(24)
  const fd = fs.openSync(file, 'r')
  try { fs.readSync(fd, head, 0, 24, 0) } finally { fs.closeSync(fd) }
  if (head.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n') throw new Error(`the icon is not a PNG: ${file}`)
  return [head.readUInt32BE(16), head.readUInt32BE(20)]
}

function checkIcon(value, folder) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('"icon" must be the path of a PNG')
  const file = path.resolve(folder, value)
  if (!fs.existsSync(file)) throw new Error(`the icon is not there: ${file}`)
  const [width, height] = pngSize(file)
  if (width !== height || width < 1024) throw new Error(`the icon must be square and at least 1024 pixels wide; this one is ${width} x ${height}`)
  return file
}

function findFile(frontend = FRONTEND) {
  return PRIVATE_FOLDERS.map(folder => path.join(frontend, folder, FILE_NAME)).find(file => fs.existsSync(file)) ?? null
}

/** What this copy is called. A file with a mistake in it stops the build: it never falls back to another name. */
function readAppIdentity({ frontend = FRONTEND, env = process.env } = {}) {
  const identity = { name: PLATFORM_NAME, homeScreenName: PLATFORM_NAME, icon: null, bundleId: PLATFORM_BUNDLE_ID, personal: false, file: null }
  // Installers made to give to other people are always plain Thinking Space (build.sh sets this).
  if (env.TS_APP_IDENTITY === 'off') return identity
  // A file named here is used instead of the private repository's: to try a name without setting it.
  const file = env.TS_APP_IDENTITY_FILE || findFile(frontend)
  if (!file) return identity
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('it must be one JSON object')
    const unknown = Object.keys(raw).filter(key => !KNOWN_KEYS.includes(key))
    if (unknown.length) throw new Error(`unknown: ${unknown.join(', ')} (known: ${KNOWN_KEYS.join(', ')})`)
    identity.file = file
    if (raw.name !== undefined) identity.name = checkName(raw.name, 'name', 40)
    identity.homeScreenName = raw.shortName !== undefined ? checkName(raw.shortName, 'shortName', 30) : identity.name
    if (raw.icon !== undefined) identity.icon = checkIcon(raw.icon, path.dirname(file))
    if (raw.bundleId !== undefined) {
      if (typeof raw.bundleId !== 'string' || !/^[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z0-9-]+){2,}$/.test(raw.bundleId)) throw new Error('"bundleId" is not a bundle id')
      identity.bundleId = raw.bundleId
    }
    identity.personal = identity.name !== PLATFORM_NAME
    return identity
  } catch (error) {
    throw new Error(`${file}: ${error.message}`)
  }
}

/** The person's one square picture, drawn as each place needs it. Kept until the picture or the drawing changes. */
function buildIcons(identity, { frontend = FRONTEND } = {}) {
  if (!identity.icon) return null
  const out = path.join(frontend, '.cache/app-identity')
  const icons = { mac: path.join(out, 'mac.png'), ios: path.join(out, 'ios.png'), web: path.join(out, 'web.png') }
  const script = path.join(__dirname, 'app-icons.swift')
  const { createHash } = require('node:crypto')
  const stamp = createHash('sha256').update(fs.readFileSync(identity.icon)).update(fs.readFileSync(script)).digest('hex')
  const stampFile = path.join(out, 'stamp')
  const current = fs.existsSync(stampFile) && fs.readFileSync(stampFile, 'utf8') === stamp
  if (current && Object.values(icons).every(file => fs.existsSync(file))) return icons
  if (process.platform !== 'darwin') {
    // Only a Mac can draw the shapes; elsewhere the picture is used as it is.
    return { mac: identity.icon, ios: identity.icon, web: identity.icon }
  }
  fs.mkdirSync(out, { recursive: true })
  fs.rmSync(stampFile, { force: true })
  execFileSync('/usr/bin/swift', [script, identity.icon, icons.mac, icons.ios, icons.web], { stdio: ['ignore', 'ignore', 'inherit'] })
  fs.writeFileSync(stampFile, stamp)
  return icons
}

/** electron-builder's settings for this copy. The package's own name is never touched: the data folder and the Keychain entry come from it. */
function electronBuilderConfig(base, identity, icons) {
  if (!identity.file) return base
  const config = structuredClone(base)
  config.appId = identity.bundleId
  config.productName = identity.name
  if (identity.personal) {
    config.extraMetadata = { ...config.extraMetadata, appDisplayName: identity.name }
    const info = config.mac.extendInfo
    info.NSAppleEventsUsageDescription = info.NSAppleEventsUsageDescription.replace(PLATFORM_NAME, () => identity.name)
  }
  if (icons) {
    for (const platform of ['mac', 'win', 'linux']) config[platform].icon = icons.mac
    config.extraResources = [...config.extraResources, { from: icons.mac, to: 'app-icon.png' }]
  }
  return config
}

/** What Xcode reads on top of the project's own values: `ios/Identity.xcconfig` includes this file when it exists. */
function writeIosFiles(identity, icons, { frontend = FRONTEND } = {}) {
  const settings = path.join(frontend, 'ios/Identity.personal.xcconfig')
  const iconSet = path.join(frontend, 'ios/App/App/Assets.xcassets/PersonalAppIcon.appiconset')
  fs.rmSync(iconSet, { recursive: true, force: true })
  if (!identity.file) {
    fs.rmSync(settings, { force: true })
    return
  }
  const lines = [
    '// Written by scripts/app-identity.cjs from app-identity.json. Not kept in git; do not edit.',
    `TS_DISPLAY_NAME = ${identity.homeScreenName}`,
    `TS_BUNDLE_ID = ${identity.bundleId}`,
  ]
  if (icons) {
    fs.mkdirSync(iconSet, { recursive: true })
    fs.copyFileSync(icons.ios, path.join(iconSet, 'icon.png'))
    fs.writeFileSync(path.join(iconSet, 'Contents.json'), `${JSON.stringify({
      images: [{ filename: 'icon.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
      info: { author: 'xcode', version: 1 },
    }, null, 2)}\n`)
    lines.push('TS_APP_ICON = PersonalAppIcon')
  }
  fs.writeFileSync(settings, `${lines.join('\n')}\n`)
}

function readRecord(home) {
  try { return JSON.parse(fs.readFileSync(recordPath(home), 'utf8')).bundleId ?? null } catch (error) {
    if (error.code === 'ENOENT') return null
    throw new Error(`${recordPath(home)} cannot be read: ${error.message}`)
  }
}

/** The bundle id never changes: on the phone a new one is a new, empty app. */
function checkBundleIdKept(identity, home) {
  const shipped = readRecord(home)
  if (shipped && shipped !== identity.bundleId) {
    throw new Error(`this Mac has shipped the app as ${shipped}, and this checkout says ${identity.bundleId}. A copy's bundle id never changes: `
      + `put "bundleId": "${shipped}" back in ${identity.file ?? `your ${FILE_NAME}`} (is your private repository in this checkout?)`)
  }
}

function writeRecord(identity, home) {
  const file = recordPath(home)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify({ bundleId: identity.bundleId, name: identity.name }, null, 2)}\n`)
  fs.renameSync(`${file}.tmp`, file)
}

/** True when a copy built from source was shipped from this Mac before the record existed: it keeps the id it has. */
function hasShippedBefore(home, applications) {
  if (readRecord(home)) return true
  const logs = path.join(home, '.thinking-space/logs')
  if (fs.existsSync(logs) && fs.readdirSync(logs).some(name => name.startsWith('checkpoint-ship'))) return true
  return applications.some(folder => fs.existsSync(path.join(folder, `${PLATFORM_NAME}.app/Contents/Resources/local-build`)))
}

/** Gives a new person's copy a bundle id of its own, once. Says what it did. */
function initIdentity({ frontend = FRONTEND, home = os.homedir(), applications = ['/Applications', path.join(home, 'Applications')] } = {}) {
  const identity = readAppIdentity({ frontend, env: {} })
  const raw = identity.file ? JSON.parse(fs.readFileSync(identity.file, 'utf8')) : {}
  if (raw.bundleId) return `This copy already has its bundle id: ${raw.bundleId}`
  if (hasShippedBefore(home, applications)) return `This copy was shipped before, so it keeps the bundle id it has: ${readRecord(home) ?? PLATFORM_BUNDLE_ID}`
  const folder = PRIVATE_FOLDERS.map(name => path.join(frontend, name)).find(dir => fs.existsSync(dir))
  if (!folder) throw new Error('make the person\'s private repository first (docs/workflows/set-up-personal-tabs-repo.md): the file lives in it')
  const file = identity.file ?? path.join(folder, FILE_NAME)
  const bundleId = `com.thinkingspace.copy-${randomBytes(5).toString('hex')}`
  fs.writeFileSync(file, `${JSON.stringify({ ...raw, bundleId }, null, 2)}\n`)
  return `Wrote ${file} with this copy's bundle id, ${bundleId}. Commit it in that repository; it never changes.`
}

const shellQuote = value => `'${String(value).replace(/'/g, `'\\''`)}'`

function main(flag) {
  if (flag === '--init') return console.log(initIdentity())
  const identity = readAppIdentity()
  if (flag === '--shell') {
    checkBundleIdKept(identity)
    return console.log([
      `APP_NAME=${shellQuote(identity.name)}`,
      `HOME_SCREEN_NAME=${shellQuote(identity.homeScreenName)}`,
      `BUNDLE_ID=${shellQuote(identity.bundleId)}`,
      `PLATFORM_BUNDLE_ID=${shellQuote(PLATFORM_BUNDLE_ID)}`,
    ].join('\n'))
  }
  if (flag === '--ios') return writeIosFiles(identity, buildIcons(identity))
  if (flag === '--record') return writeRecord(identity)
  if (flag) throw new Error(`unknown flag ${flag}`)
  console.log(`Name          ${identity.name}\nHome screen   ${identity.homeScreenName}\nIcon          ${identity.icon ?? 'the tree'}\nBundle id     ${identity.bundleId}\nFrom          ${identity.file ?? `no ${FILE_NAME}: plain Thinking Space`}`)
}

module.exports = { PLATFORM_NAME, PLATFORM_BUNDLE_ID, readAppIdentity, buildIcons, electronBuilderConfig, writeIosFiles, checkBundleIdKept, writeRecord, initIdentity, shellQuote }

if (require.main === module) {
  try { main(process.argv[2]) } catch (error) {
    console.error(`app identity: ${error.message}`)
    process.exit(1)
  }
}
