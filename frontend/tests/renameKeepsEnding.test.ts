import { expect, it } from 'vitest'
import { keptFileEndingBlock } from '@/services/lego_blocks/units/shownFileNameBlock'

// Rename marks the whole name on the Mac: who types a new one types over the ending too.
it.each([
  ['Plans', 'Garden.md', 'Plans.md'],
  ['Plan v1.2', 'Garden.md', 'Plan v1.2.md'],
  ['Mr.Smith', 'Garden.md', 'Mr.Smith.md'],
  ['Map', 'Old.excalidraw.md', 'Map.excalidraw.md'],
  ['Boat', 'IMG_1.JPG', 'Boat.JPG'],
  ['Plans.md', 'Garden.md', 'Plans.md'],
  ['Plans.txt', 'Garden.md', 'Plans.txt'],
  ['COPYING', 'LICENSE', 'COPYING'],
  ['.hidden', 'Garden.md', '.hidden'],
  ['notes', '.gitignore', 'notes'],
  [' ', 'Garden.md', ''],
])('"%s" typed over %s is "%s"', (typed, name, kept) => {
  expect(keptFileEndingBlock(typed, name)).toBe(kept)
})
