#!/usr/bin/env node
// Looks inside a built Mac app and fails if a rename would cost the person their data or their saved secrets.
//   node scripts/check-app-identity.cjs <path to the .app>
// Electron names the data folder and the Keychain entry after the package file inside the app: its
// `productName` if it has one, else its `name`. So `name` must be thinking-space and there must be no
// `productName`, whatever the app is called (docs/reference/APP-IDENTITY.md).
const path = require('node:path')
const { createRequire } = require('node:module')

const INTERNAL = 'thinking-space'
const app = path.resolve(process.argv[2] ?? '')
// electron-builder's own copy of asar reads the package.
const asar = createRequire(createRequire(path.join(__dirname, '../electron/package.json')).resolve('app-builder-lib'))('@electron/asar')
const archive = path.join(app, 'Contents/Resources/app.asar')
const pkg = JSON.parse(asar.extractFile(archive, 'package.json').toString('utf8'))
const main = asar.extractFile(archive, 'build/src/index.js').toString('utf8')

const problems = []
if (pkg.name !== INTERNAL) problems.push(`the package is called ${pkg.name}, not ${INTERNAL}`)
if (pkg.productName !== undefined) problems.push(`the package has a productName (${pkg.productName})`)
const firstImport = /require\("([^"]+)"\)/g
const required = [...main.matchAll(firstImport)].map(match => match[1]).filter(name => name !== 'tslib')
if (required[0] !== './lego_blocks/appIdentityPinBlock') problems.push(`the pin does not run first (${required[0]} does)`)
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`data folder and Keychain entry stay "${INTERNAL}"; shown as "${pkg.appDisplayName ?? 'Thinking Space'}"`)
