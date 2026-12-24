import { expect, it } from 'vitest'

import { documentKindBlock } from '@/components/lego_blocks/units/documentKindBlock'

// The viewer of text files is four viewers in one, and parts by these answers.
const kindOf = (path: string) => {
  const kind = documentKindBlock(path)
  return (['isExcalidrawDoc', 'isHtmlDoc', 'isCodeDoc', 'isProse'] as const).filter(name => kind[name])
}

it('a file is exactly one of the four kinds', () => {
  expect(kindOf('notes/a.md')).toEqual(['isProse'])
  expect(kindOf('notes/a.txt')).toEqual(['isProse'])
  expect(kindOf('notes/a.excalidraw.md')).toEqual(['isExcalidrawDoc'])
  expect(kindOf('pages/a.html')).toEqual(['isHtmlDoc'])
  expect(kindOf('code/a.py')).toEqual(['isCodeDoc'])
})

it('a drawing and an HTML page are edited from the button only, and have no mindmap', () => {
  for (const path of ['a.excalidraw.md', 'a.html']) expect(documentKindBlock(path)).toMatchObject({ canHoldToEdit: false, supportsMindmap: false })
  expect(documentKindBlock('a.md')).toMatchObject({ canHoldToEdit: true, supportsMindmap: true })
  expect(documentKindBlock('a.py')).toMatchObject({ canHoldToEdit: true, supportsMindmap: false })
})

it('the header has the name and the folders above it', () => {
  expect(documentKindBlock('work/plans/a.md')).toMatchObject({ filename: 'a.md', breadcrumb: 'work / plans' })
  expect(documentKindBlock('a.md')).toMatchObject({ filename: 'a.md', breadcrumb: '' })
})
