// How often ⌘K and the explorer put the right note first, on a made-up vault and what a person would type.
// It asks the real engine; only the tables and the full-text files it reads are made up.
import { expect, it, vi } from 'vitest'
import { tokenizeFullTextBlock } from '@/services/lego_blocks/units/fullTextTokenizeBlock'
import { searchVaultOrch } from '@/services/orchestrators/vaultSearchOrch'
import { madeUpVault, SEARCHES } from './fixtures/searchVault'

const vault = vi.hoisted(() => ({ notes: [] as import('./fixtures/searchVault').MadeUpNote[], words: new Map<string, Set<string>>() }))
const nameOf = (path: string) => path.split('/').pop()!.replace(/\.md$/, '')

vi.mock('@/services/lego_blocks/integrations/dbBlock', () => ({
  onCacheTablesWrittenBlock: () => () => undefined,
  getVaultAssetIndexRecords: async () => [],
  getVaultFileIndexRecords: async () => vault.notes.map(({ path, daysOld = 0 }) => ({ path, size: 1, mtime: Date.now() / 1000 - daysOld * 86_400 - 60 })),
  getNodeSearchSummaries: async () => vault.notes.map(({ path, title = nameOf(path), tags = [], body }) => ({
    filePath: path, title, tags, searchText: `${title} ${tags.join(' ')} ${body.slice(0, 60)}`.toLowerCase(),
  })),
}))
// As the index answers: three letters or more find what begins with them, fewer only the word itself.
vi.mock('@/services/orchestrators/fullTextIndexOrch', () => ({
  resetFullTextReaderOrch: () => undefined,
  lookupFullTextOrch: async (tokens: string[]) => new Map(tokens.flatMap((token) => {
    const words = tokenizeFullTextBlock(token)
    if (words.length === 0) return []
    const sets = words.map(word => new Set([...vault.words].flatMap(([term, paths]) => (term === word || (word.length >= 3 && term.startsWith(word)) ? [...paths] : []))))
    return [[token, new Set([...sets[0]].filter(path => sets.every(set => set.has(path))))] as const]
  })),
}))

const fillers = Number(process.env.SEARCH_FILLERS ?? 400)
vault.notes = madeUpVault(fillers)
for (const { path, title, tags = [], body } of vault.notes) {
  for (const term of tokenizeFullTextBlock(`${title ?? nameOf(path)} ${tags.join(' ')} ${body}`)) {
    if (!vault.words.has(term)) vault.words.set(term, new Set())
    vault.words.get(term)!.add(path)
  }
}

it('puts the note that was meant first', async () => {
  const missed: string[] = []
  let inFive = 0
  for (const [kind, typed, wanted] of SEARCHES) {
    const { hits } = await searchVaultOrch(typed, { kind: 'file' })
    const place = hits.findIndex(({ path }) => path === `${wanted}.md`) + 1
    if (place > 0 && place <= 5) inFive += 1
    if (place !== 1) missed.push(`${kind}: "${typed}" has "${wanted}" at ${place || 'no place'}, first is "${hits[0]?.path ?? 'nothing'}"`)
  }
  if (process.env.SEARCH_FILLERS) console.log(`first ${SEARCHES.length - missed.length}, in five ${inFive}, of ${SEARCHES.length}\n${missed.join('\n')}`)
  expect(missed).toEqual([])
})
