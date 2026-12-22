import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// `tsc` alone leaves the output of deleted source files in electron/build, and all of that
// folder is packed. compile-electron.mjs empties it first, so every build must go through it.
const FRONTEND = join(__dirname, '..')
const read = (path: string) => readFileSync(join(FRONTEND, path), 'utf8')

describe('compiling the desktop main process', () => {
  it('every way of building it empties the folder first, and before the engines go in', () => {
    const builds = [
      ...read('../build.sh').split(/(?=do_step "Electron compile)/).slice(1),
      JSON.parse(read('electron/package.json')).scripts.build as string,
      read('electron/scripts/build-lite.js'),
    ]
    expect(builds).toHaveLength(4)
    for (const build of builds) {
      const compile = build.indexOf('compile-electron.mjs')
      expect(compile).toBeGreaterThan(-1)
      expect(build.indexOf('bundle-engines.mjs')).toBeGreaterThan(compile)
    }
  })

  it('nothing compiles it with a bare tsc', () => {
    const emits = /\btsc\b(?!.*--noEmit)/
    expect(read('../build.sh').split('\n').filter(line => line.includes('ELECTRON_DIR') && emits.test(line))).toEqual([])
    expect(JSON.parse(read('electron/package.json')).scripts.build).not.toMatch(emits)
    expect(read('electron/scripts/build-lite.js')).not.toMatch(emits)
  })
})
