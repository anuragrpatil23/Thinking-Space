#!/usr/bin/env node
// Compiles the desktop app's main process into electron/build. The folder is emptied first:
// `tsc` never removes the output of a source file that is gone, and the package takes all of
// `build/`, so deleted code would go on shipping. Every way of building the desktop app runs
// this, then `bundle-engines.mjs`, which writes into the same folder.

import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ELECTRON = join(dirname(fileURLToPath(import.meta.url)), '..', 'electron')
const tsc = createRequire(join(ELECTRON, 'package.json')).resolve('typescript/bin/tsc')

rmSync(join(ELECTRON, 'build'), { recursive: true, force: true })
const result = spawnSync(process.execPath, [tsc], { cwd: ELECTRON, stdio: 'inherit' })
if (result.error) throw result.error
process.exit(result.status ?? 1)
