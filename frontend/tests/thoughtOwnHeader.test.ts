import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/services/orchestrators/vaultSyncOrch', () => ({ syncSingleFile: async () => undefined }))
vi.mock('@/services/lego_blocks/integrations/dbBlock', () => ({ getNodeByKey: async () => undefined }))
import { createThought } from '@/services/orchestrators/thoughtsOrch'

let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => { vault = createMemoryVaultFsBlock(); setVaultFSInstance(vault.fs) })

async function created(content: string): Promise<string> {
  await createThought({ folder_path: 'notes', filename: 'lamps.md', content, title: null, date_header: false, emotions: [], note_kind: 'none' })
  return String(vault.files.get('notes/lamps.md'))
}

// A whole note put back from a draft has its own properties: they stay the only ones.
describe('a new note from a text that has properties already', () => {
  const NOTE = '---\ntitle: Lamps\ndate: 2026-08-01\n---\n\nWarm.\n'

  it.each([
    ['as this app writes it', NOTE],
    ['with Windows line ends', NOTE.replace(/\n/g, '\r\n')],
    ['with nothing under them', '---\ntitle: Lamps\ndate: 2026-08-01\n---'],
  ])('%s', async (_how, content) => {
    const written = await created(content)
    expect(written.startsWith(content.slice(0, content.indexOf('01') + 2))).toBe(true)
    expect(written.match(/^title:/gm)).toHaveLength(1)
    expect(written.match(/^---\r?$/gm)).toHaveLength(2)
    expect(written).toContain('uuid: ')
    if (content.includes('\r')) expect(written.replace(/\r\n/g, '')).not.toContain('\n')
  })
})
