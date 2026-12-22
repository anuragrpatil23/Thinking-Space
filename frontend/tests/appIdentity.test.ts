import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pinAppIdentityBlock, readDisplayNameBlock } from '../electron/src/lego_blocks/appIdentityBlock'

// A copy's name and icon are free to change; its data folder, Keychain entry and bundle id are not
// (docs/reference/APP-IDENTITY.md).

const FRONTEND = path.join(__dirname, '..')
const require = createRequire(import.meta.url)
const identityScript = require('../scripts/app-identity.cjs')
const base = JSON.parse(fs.readFileSync(path.join(FRONTEND, 'electron/electron-builder.config.json'), 'utf8'))

let root: string
let frontend: string
let home: string
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'app-identity-'))
  frontend = path.join(root, 'frontend')
  home = path.join(root, 'home')
  fs.mkdirSync(path.join(frontend, 'src/personal_extension/my-tabs'), { recursive: true })
  fs.mkdirSync(path.join(frontend, 'ios/App/App/Assets.xcassets'), { recursive: true })
  fs.mkdirSync(home)
})
afterEach(() => { fs.rmSync(root, { recursive: true, force: true }) })

const file = () => path.join(frontend, 'src/personal_extension/my-tabs/app-identity.json')
const save = (value: unknown) => fs.writeFileSync(file(), typeof value === 'string' ? value : JSON.stringify(value))
const read = (env = {}) => identityScript.readAppIdentity({ frontend, env })
const init = () => identityScript.initIdentity({ frontend, home, applications: [path.join(root, 'Applications')] })
function savePng(name: string, width: number, height: number) {
  const head = Buffer.alloc(24)
  head.write('\x89PNG\r\n\x1a\n', 0, 'latin1')
  head.writeUInt32BE(width, 16)
  head.writeUInt32BE(height, 20)
  fs.writeFileSync(path.join(path.dirname(file()), name), head)
}

describe('app-identity.json', () => {
  it('missing means plain Thinking Space, and the packaging settings untouched', () => {
    expect(read()).toEqual({ name: 'Thinking Space', homeScreenName: 'Thinking Space', icon: null, bundleId: 'com.anurag.thinking-space', personal: false, file: null })
    expect(identityScript.electronBuilderConfig(base, read(), null)).toBe(base)
    identityScript.writeIosFiles(read(), null, { frontend })
    expect(fs.existsSync(path.join(frontend, 'ios/Identity.personal.xcconfig'))).toBe(false)
  })

  it('names the app, and the home screen when it has a short name', () => {
    save({ name: "Maya's Desk" })
    expect(read()).toMatchObject({ name: "Maya's Desk", homeScreenName: "Maya's Desk", personal: true, bundleId: 'com.anurag.thinking-space' })
    save({ name: "Maya's Desk", shortName: 'Desk' })
    expect(read().homeScreenName).toBe('Desk')
  })

  it('is left out of installers made for other people', () => {
    save({ name: 'Desk' })
    expect(read({ TS_APP_IDENTITY: 'off' }).name).toBe('Thinking Space')
  })

  it.each(['a/b', 'a:b', 'a"b', '$(HOME)', '`x`', 'a\nb', '.hidden', 'Desk.app', '  ', '-x'])('refuses the name %j', (name) => {
    save({ name })
    expect(read).toThrow(/"name"/)
  })

  it('stops on a mistake instead of falling back to another name', () => {
    save('{ "name": ')
    expect(read).toThrow(file())
    save({ nmae: 'Desk' })
    expect(read).toThrow(/unknown: nmae/)
  })

  it('takes one square PNG of at least 1024 pixels', () => {
    save({ icon: 'icon.png' })
    expect(read).toThrow(/not there/)
    savePng('icon.png', 512, 512)
    expect(read).toThrow(/512 x 512/)
    savePng('icon.png', 1024, 1025)
    expect(read).toThrow(/square/)
    savePng('icon.png', 1024, 1024)
    expect(read().icon).toBe(path.join(path.dirname(file()), 'icon.png'))
  })

  it('reaches a shell in one piece', () => {
    const said = execFileSync('/bin/bash', ['-c', `X=${identityScript.shellQuote("Maya's  Désk & co")}; printf %s "$X"`], { encoding: 'utf8' })
    expect(said).toBe("Maya's  Désk & co")
  })
})

describe('a renamed build', () => {
  it('changes what is seen and never the package name the data folder and Keychain entry come from', () => {
    save({ name: 'Desk' })
    const config = identityScript.electronBuilderConfig(base, read(), { mac: '/x/mac.png' })
    expect(config).toMatchObject({ productName: 'Desk', appId: 'com.anurag.thinking-space', extraMetadata: { appDisplayName: 'Desk' }, mac: { icon: '/x/mac.png' } })
    expect(Object.keys(config.extraMetadata)).toEqual(['appDisplayName'])
    expect(config.mac.extendInfo.NSAppleEventsUsageDescription).toMatch(/^Desk goes/)
    expect(base.productName).toBe('Thinking Space')
  })

  it('has a package file that names the data folder, and nothing over it', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(FRONTEND, 'electron/package.json'), 'utf8'))
    expect(pkg.name).toBe('thinking-space')
    expect(pkg.productName).toBeUndefined()
    expect(base.extraMetadata).toBeUndefined()
  })

  it('gives Xcode the name, and takes it away again with the file', () => {
    save({ name: 'Desk' })
    identityScript.writeIosFiles(read(), null, { frontend })
    const settings = path.join(frontend, 'ios/Identity.personal.xcconfig')
    expect(fs.readFileSync(settings, 'utf8')).toContain('TS_DISPLAY_NAME = Desk\nTS_BUNDLE_ID = com.anurag.thinking-space\n')
    fs.rmSync(file())
    identityScript.writeIosFiles(read(), null, { frontend })
    expect(fs.existsSync(settings)).toBe(false)
  })
})

describe('the bundle id', () => {
  it('is made once for a new copy and then kept', () => {
    save({ name: 'Desk' })
    init()
    const { bundleId } = read()
    expect(bundleId).toMatch(/^com\.thinkingspace\.copy-[0-9a-f]{10}$/)
    expect(read().name).toBe('Desk')
    init()
    expect(read().bundleId).toBe(bundleId)
  })

  it('stays what it is for a copy that shipped before', () => {
    fs.mkdirSync(path.join(root, 'Applications/Thinking Space.app/Contents/Resources'), { recursive: true })
    fs.writeFileSync(path.join(root, 'Applications/Thinking Space.app/Contents/Resources/local-build'), '')
    expect(init()).toContain('com.anurag.thinking-space')
    expect(fs.existsSync(file())).toBe(false)
  })

  it('stops a ship that would change it', () => {
    save({ bundleId: 'com.thinkingspace.copy-1' })
    identityScript.checkBundleIdKept(read(), home)
    identityScript.writeRecord(read(), home)
    identityScript.checkBundleIdKept(read(), home)
    fs.rmSync(file())
    expect(() => identityScript.checkBundleIdKept(read(), home)).toThrow(/never changes/)
  })
})

describe('the pin in the main process', () => {
  const run = (name: string, userData: string, flag = false) => {
    const state = { name, userData }
    const app = {
      getName: () => state.name,
      setName: vi.fn((next: string) => { state.name = next }),
      getPath: (key: string) => (key === 'appData' ? '/data' : state.userData),
      setPath: vi.fn((_key: string, next: string) => { state.userData = next }),
      commandLine: { hasSwitch: () => flag },
    }
    pinAppIdentityBlock(app)
    return { app, state }
  }

  it('does nothing when the names are right, as in every install today', () => {
    const { app } = run('thinking-space', '/data/thinking-space')
    expect(app.setName).not.toHaveBeenCalled()
    expect(app.setPath).not.toHaveBeenCalled()
  })

  it('puts both back when a display name got into them', () => {
    const { state } = run('Desk', '/data/Desk')
    expect(state).toEqual({ name: 'thinking-space', userData: '/data/thinking-space' })
  })

  it('leaves a run with a data folder of its own alone', () => {
    const { state } = run('Desk', '/tmp/own', true)
    expect(state).toEqual({ name: 'thinking-space', userData: '/tmp/own' })
  })

  it('reads the shown name from the package file',  () => {
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'thinking-space', appDisplayName: 'Desk' }))
    expect(readDisplayNameBlock(root)).toBe('Desk')
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'thinking-space' }))
    expect(readDisplayNameBlock(root)).toBe('Thinking Space')
  })

  it('is the first thing the main process loads', () => {
    const imports = fs.readFileSync(path.join(FRONTEND, 'electron/src/index.ts'), 'utf8').match(/^import (?!type).*$/gm)
    expect(imports?.[0]).toBe("import './lego_blocks/appIdentityPinBlock';")
  })
})
