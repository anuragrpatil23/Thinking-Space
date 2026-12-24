// The icon package as one file, for the tests. Imported as it is, it is 4,541 files, and every program that drew
// a page spent some 3 s on finding them. It brings the same icons as one file too (`index.cjs.js`), but Node takes
// that for the other kind of module by its name; a copy with the right name is all it needs.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function iconsInOneFile(frontend) {
  const from = join(frontend, 'node_modules/@phosphor-icons/react')
  const { version } = JSON.parse(readFileSync(join(from, 'package.json'), 'utf-8'))
  const folder = join(frontend, '.cache/vitest')
  const file = join(folder, `phosphor-icons-${version}.cjs`)
  // Written each time, so that a copy cut short or changed never stays.
  mkdirSync(folder, { recursive: true })
  writeFileSync(`${file}.${process.pid}`, readFileSync(join(from, 'dist/index.cjs.js')))
  renameSync(`${file}.${process.pid}`, file)
  return file
}
