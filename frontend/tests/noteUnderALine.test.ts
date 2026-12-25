import { beforeEach, describe, expect, it } from 'vitest'

import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { appendMemorizedSessionInPlace } from '@/services/lego_blocks/units/memorizedSessionsBlock'
import { readMarkdownDocument, saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'
import { stampUuidInFrontmatter } from '@/services/orchestrators/vaultIndexBackfillOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

// A note can open with a line across the page and have another one below: what stands between is its text.
const LINES = '---\nWarm light comes first.\n---\nThen the rest.\n'
const PROPERTIES = '---\r\ntitle: Lamps\r\nmade:\r\n  uuid: x1\r\n---\nWarm.\n'

let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => { vault = createMemoryVaultFsBlock(); setVaultFSInstance(vault.fs) })

async function saved(before: string, after: string): Promise<string> {
  vault.files.set('Lamps.md', before)
  const { mtime, hash } = await readMarkdownDocument('Lamps.md')
  await saveMarkdownDocument({ path: 'Lamps.md', content: after, baseMtime: mtime, baseHash: hash, baseContent: before })
  return String(vault.files.get('Lamps.md'))
}

describe('a note whose first line is a line across the page', () => {
  it('is saved as it was typed', async () => {
    expect(await saved(LINES, `${LINES}More.\n`)).toBe(`${LINES}More.\n`)
  })

  it('gets no id and no memorized times in its text', () => {
    expect(stampUuidInFrontmatter(LINES, 'u1')).toBeNull()
    expect(appendMemorizedSessionInPlace(LINES, new Date(0), new Date(9))).toBeNull()
  })
})

describe('a note with properties', () => {
  it('is stamped when it is saved', async () => {
    expect(await saved(PROPERTIES, `${PROPERTIES}More.\n`)).toContain('updated_at: "')
  })

  it('gets an id of its own, and keeps each line end', () => {
    expect(stampUuidInFrontmatter(PROPERTIES, 'u1')).toBe(PROPERTIES.replace('title', 'uuid: "u1"\r\ntitle'))
  })
})
