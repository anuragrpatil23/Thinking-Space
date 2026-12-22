import { readFileSync, realpathSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error a plain Node script, without types
import { loadedTwice } from '../scripts/look/twiceLoaded.mjs'
import config from '../vite.config'
import { viteCacheDir } from '../viteCacheDir'

// Two copies of one of these in a page break it, on some loads and not on others:
// "multiple instances of @codemirror/state are loaded", "Invalid hook call".
const ONE_COPY = ['@codemirror/state', '@codemirror/view', '@codemirror/language', '@lezer/common', '@lezer/highlight', 'react', 'react-dom']
const FRONTEND = resolve(__dirname, '..')

describe('a package that must be loaded once', () => {
  it.each(ONE_COPY)('%s is installed once', (name) => {
    const { packages } = JSON.parse(readFileSync(resolve(FRONTEND, 'package-lock.json'), 'utf8')) as { packages: Record<string, unknown> }
    const copies = Object.keys(packages).filter(path => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`))
    expect(copies).toEqual([`node_modules/${name}`])
  })

  it('is prebuilt in this checkout, never in the node_modules its worktrees share', () => {
    const { cacheDir } = config as { cacheDir?: string }
    expect(cacheDir).toBeTruthy()
    const inside = relative(realpathSync(FRONTEND), resolve(realpathSync(FRONTEND), cacheDir!))
    expect(isAbsolute(inside) || inside.startsWith('..')).toBe(false)
    expect(inside.split('/')).not.toContain('node_modules')
  })

  it('is prebuilt apart for each port, so a second server does not rewrite the first one\'s', () => {
    const first = viteCacheDir(['node', 'vite'], {})
    const second = viteCacheDir(['node', 'vite', '--port', '5175', '--strictPort'], {})
    expect(new Set([first, second, viteCacheDir(['node', 'vite', '--port=5176'], {})]).size).toBe(3)
    expect(viteCacheDir(['node', 'vite', '--port', '5175'], { TS_VITE_CACHE_DIR: '.cache/mine' })).toBe('.cache/mine')
  })

  it('is noticed by `npm run look` when a page loads it from two addresses', () => {
    const at = 'http://localhost:5173/node_modules/.vite/deps/'
    // as a server left with another one's files served it, 2026-12-22
    expect(loadedTwice([`${at}chunk-SWEOS2JJ.js?v=31aee294`, `${at}react.js?v=31aee294`, `${at}chunk-SWEOS2JJ.js`])).toHaveLength(1)
    expect(loadedTwice([`${at}chunk-A.js?v=1`, `${at}react.js?v=1`, `${at}react.js?v=1`, 'http://localhost:5173/src/main.tsx?t=1'])).toEqual([])
  })
})
