// Gives a person's tabs repository its structure: the rules file, the index, and the three
// docs folders (workflows, reference, history). Copies personal-tabs-repo-template/ into
// src/personal_extension/my-tabs/ and never overwrites a file that is already there, so it is
// safe to run again. Guide: docs/workflows/set-up-personal-tabs-repo.md.
//
//   npm run tabs:init            write what is missing
//   npm run tabs:init -- --dir <folder>   into another folder (used by the test)

import { cpSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const template = join(here, 'personal-tabs-repo-template')
const dirFlag = process.argv.indexOf('--dir')
const target = dirFlag > -1 ? resolve(process.argv[dirFlag + 1]) : resolve(here, '../src/personal_extension/my-tabs')

function templateFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? templateFiles(full) : [full]
  })
}

mkdirSync(target, { recursive: true })
const written = []
const kept = []
for (const file of templateFiles(template)) {
  const rel = relative(template, file)
  const dest = join(target, rel)
  if (existsSync(dest)) { kept.push(rel); continue }
  mkdirSync(dirname(dest), { recursive: true })
  cpSync(file, dest)
  written.push(rel)
}

console.log(`Tabs repository: ${target}`)
for (const rel of written) console.log(`  wrote  ${rel}`)
for (const rel of kept) console.log(`  kept   ${rel} (already there)`)
if (!existsSync(join(target, '.git'))) {
  console.log('\nThis folder is not a git repository yet. Do step 2 of docs/workflows/set-up-personal-tabs-repo.md.')
}
