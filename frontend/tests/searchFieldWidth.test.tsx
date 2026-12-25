// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { SearchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'

it('a width asked for is not held to the usual one', () => {
  const classes = (className?: string) => render(<SearchFieldBlock value="" onChange={() => {}} className={className} />).container.firstElementChild!.className
  expect(classes()).toContain('sm:max-w-[280px]')
  expect(classes('w-[340px]')).not.toContain('max-w-[280px]')
  expect(classes('max-w-none')).toContain('w-full')
})
