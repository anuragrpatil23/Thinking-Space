import path from 'node:path'
import { expect, it } from 'vitest'
import { slashPathBlock } from './helpers/slashPathBlock'

it('gives the same way on Windows as on a Mac', () => {
  expect(slashPathBlock('C:\\code\\src', 'C:\\code\\src\\components\\kit\\UIKit.ts', path.win32)).toBe('components/kit/UIKit.ts')
  expect(slashPathBlock('docs', 'docs/contracts/SECURITY.md', path.win32)).toBe('contracts/SECURITY.md')
  expect(slashPathBlock('/code/src', '/code/src/components/kit/UIKit.ts', path.posix)).toBe('components/kit/UIKit.ts')
})

it('leaves a backslash that is part of a name on a Mac', () => {
  expect(slashPathBlock('/a', '/a/b\\c.ts', path.posix)).toBe('b\\c.ts')
})
