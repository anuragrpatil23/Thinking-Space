import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { expect, it } from 'vitest'

const SRC = join(__dirname, '../src')
const files = (readdirSync(SRC, { recursive: true }) as string[]).filter(file => /\.tsx?$/.test(file))

/** The muted colour is the quietest that still reads (4.5 to 1). Thinned once more, it was 2.8 (docs/contracts/UI-STYLES.md). */
it('no words wear the muted colour thinned', () => {
  const thinned = files.flatMap(file => readFileSync(join(SRC, file), 'utf8').split('\n')
    .filter(line => /\btext-(micro|caption|label|body)\b/.test(line) && /(?<![\w:-])text-muted-foreground\/\d/.test(line) && !/cursor-not-allowed|disabled|future|line-through|blank &&|hasArticles|>\s*[·–—]/.test(line))
    .map(line => `${relative(SRC, join(SRC, file))}: ${line.trim().slice(0, 120)}`))
  expect(thinned).toEqual([])
})
