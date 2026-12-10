#!/usr/bin/env node
// Keeps the vault's Obsidian Excalidraw plugin current as part of every build.
//
// This used to be a button on the Tools > Excalidraw++ page. The page is gone,
// so build.sh runs this instead. It only ever updates a plugin that is already
// installed: it never installs or enables one. It always exits 0, because
// being offline or rate-limited by GitHub must not fail a build.
//
// The app's own installer (frontend/electron/src/index.ts,
// installOrUpdateExcalidrawPlugin) does the same download for the IPC path.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const PLUGIN_ID = 'obsidian-excalidraw-plugin'
const RELEASE_API = 'https://api.github.com/repos/zsviczian/obsidian-excalidraw-plugin/releases/latest'
const REQUIRED_ASSETS = ['manifest.json', 'main.js']
const OPTIONAL_ASSETS = ['styles.css']
const TIMEOUT_MS = 20_000

const log = (message) => console.log(`[excalidraw-plugin] ${message}`)

function readVaultRoot() {
  if (process.env.THINKSPC_VAULT_ROOT) return process.env.THINKSPC_VAULT_ROOT
  const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '..', '.env')
  if (!existsSync(envPath)) return null
  for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
    const match = line.match(/^\s*THINKSPC_VAULT_ROOT\s*=\s*(.*)$/)
    if (match) return match[1].trim().replace(/^(['"])(.*)\1$/, '$2')
  }
  return null
}

function compareSemver(a, b) {
  const parse = (v) => String(v).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0)
  const [x, y] = [parse(a), parse(b)]
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

async function get(url, accept) {
  const response = await fetch(url, {
    headers: { Accept: accept, 'User-Agent': 'excalidraw-plugin-updater' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`)
  return response
}

async function main() {
  const vaultRoot = readVaultRoot()
  if (!vaultRoot) return log('skipped: THINKSPC_VAULT_ROOT is not set')

  const pluginDir = join(vaultRoot, '.obsidian', 'plugins', PLUGIN_ID)
  const manifestPath = join(pluginDir, 'manifest.json')
  if (!existsSync(manifestPath)) return log('skipped: plugin is not installed in the vault')

  const installed = JSON.parse(readFileSync(manifestPath, 'utf-8')).version
  const release = await (await get(RELEASE_API, 'application/vnd.github+json')).json()
  const latest = release.tag_name
  if (!latest || compareSemver(installed, latest) >= 0) return log(`up to date (${installed})`)

  const assets = new Map((release.assets ?? []).map((asset) => [asset.name, asset.browser_download_url]))
  for (const name of REQUIRED_ASSETS) {
    if (!assets.has(name)) throw new Error(`release ${latest} is missing ${name}`)
  }

  // Download everything before touching the vault, then swap each file in with
  // a rename, so a failed download never leaves a half-updated plugin.
  const downloads = []
  for (const name of [...REQUIRED_ASSETS, ...OPTIONAL_ASSETS]) {
    if (!assets.has(name)) continue
    const data = Buffer.from(await (await get(assets.get(name), 'application/octet-stream')).arrayBuffer())
    downloads.push({ name, data })
  }
  // manifest.json carries the version, so it goes last: an interrupted swap
  // still reads as the old version and the next build retries.
  downloads.sort((a, b) => Number(a.name === 'manifest.json') - Number(b.name === 'manifest.json'))
  for (const { name, data } of downloads) {
    const target = join(pluginDir, name)
    writeFileSync(`${target}.tmp`, data)
    renameSync(`${target}.tmp`, target)
  }
  log(`updated ${installed} -> ${latest}`)
}

main().catch((error) => {
  log(`skipped: ${error instanceof Error ? error.message : String(error)}`)
})
