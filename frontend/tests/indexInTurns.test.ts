import { describe, expect, it } from 'vitest'
import { inTurnsBlock } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'

const DAY = 86_400
const NOW = 1_800_000_000
const note = (path: string, touchedDaysAgo: number, madeDaysAgo = touchedDaysAgo) =>
  ({ path, size: 1, mtime: NOW - touchedDaysAgo * DAY, ctime: NOW - madeDaysAgo * DAY })
const order = (...notes: ReturnType<typeof note>[]) => inTurnsBlock(notes, NOW).map(({ path }) => path)

describe('the order notes are read in', () => {
  it('is what was touched lately, then the old, then the backups', () => {
    expect(order(note('old project/readme.md', 900), note('Backups/today.md', 0), note('journal/today.md', 0), note('ideas.md', 20)))
      .toEqual(['ideas.md', 'journal/today.md', 'old project/readme.md', 'Backups/today.md'])
  })

  it('has an original before its copy', () => {
    expect(order(note('plan copy.md', 1, 1), note('plan.md', 1, 40))).toEqual(['plan.md', 'plan copy.md'])
  })
})
