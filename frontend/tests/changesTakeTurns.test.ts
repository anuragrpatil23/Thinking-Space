// @vitest-environment node
// A file that is read, changed and written back by hand loses what another window or program wrote in
// between (found in 14 places on 2026-12-24). This finds a new one: a function that reads the vault and
// writes it without `expected`. A whole file by design is one line in `may`, with why.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const may: Record<string, string> = {
  'services/orchestrators/tabDataOrch.ts': 'reads after the write, to compare',
  'services/lego_blocks/integrations/projectsStorageBlock.ts': 'projects.md is a copy for reading, made anew from the registry',
  'services/lego_blocks/integrations/syncStoreBlock.ts': 'only reads and writes; who calls it takes the turns',
}

const VAULT = String.raw`(?:\bfs|\bvaultFs|\bgetVaultFS\(\))`

/** The lines, counted from 1, where a function that reads the vault writes it without `expected`. */
function changesByHand(text: string): number[] {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, all => all.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
  const found: number[] = []
  let line = 1
  for (const part of code.split(/^(?=(?:export )?(?:default )?(?:async )?(?:function|const|class) )/m)) {
    if (new RegExp(String.raw`${VAULT}\.read\(|\breadIfThereBlock\(`).test(part)) {
      for (const { index } of part.matchAll(new RegExp(String.raw`${VAULT}\.write\(`, 'g'))) {
        if (!part.slice(index, index + 300).includes('expected')) found.push(line + part.slice(0, index).split('\n').length - 1)
      }
    }
    line += part.split('\n').length - 1
  }
  return found
}

it('finds a change made by hand, and leaves one that is refused when the file changed', () => {
  const by = (write: string) => `const a = 1\nexport async function add(fs) {\n  const now = await fs.read(path)\n  ${write}\n}\n`
  expect(changesByHand(by('await fs.write(path, `${now}x`)'))).toEqual([4])
  expect(changesByHand(by('await fs.write(path, `${now}x`, { expected: now })'))).toEqual([])
})

it('no file in the vault is read, changed and written back by hand', () => {
  const src = join(process.cwd(), 'src')
  const found = readdirSync(src, { recursive: true, encoding: 'utf-8' })
    .filter(file => /\.tsx?$/.test(file) && !/(?:^|\/)(?:tests|node_modules|engines|mac|command)\//.test(file) && !may[file])
    .flatMap(file => changesByHand(readFileSync(join(src, file), 'utf-8')).map(line => `src/${file}:${line}`))
  expect(found, 'use changeFileBlock(path, now => next), which makes the change to the file as it is now, after every other window').toEqual([])
})
