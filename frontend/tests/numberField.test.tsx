// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it } from 'vitest'
import { NumberFieldBlock } from '@/kit/UIKit'
import { setRegionFormatBlock } from '@/services/lego_blocks/units/regionFormatBlock'

afterEach(() => { cleanup(); setRegionFormatBlock('auto') })

/** What the field gives after the words are typed one letter at a time, and what it shows once left. */
function typed(region: string, words: string): [number | null, string] {
  setRegionFormatBlock(region)
  let given: number | null = null
  function Page() {
    const [value, setValue] = useState<number | null>(null)
    given = value
    return <NumberFieldBlock label="Rent" value={value} onChange={setValue} />
  }
  render(<Page />)
  const field = screen.getByLabelText('Rent') as HTMLInputElement
  for (const letter of words) fireEvent.change(field, { target: { value: field.value + letter } })
  fireEvent.blur(field)
  const shown = field.value
  cleanup()
  return [given, shown]
}

it('takes a comma for thousands where the region writes them so', () => {
  expect(typed('en-US', '1,240')).toEqual([1240, '1240'])
  expect(typed('en-US', '1,240.50')).toEqual([1240.5, '1240.5'])
  expect(typed('en-IN', '12,34,567')).toEqual([1234567, '1234567'])
  expect(typed('de-DE', '1.240,5')).toEqual([1240.5, '1240.5'])
})

it('takes it for the decimal point everywhere else, and a point too', () => {
  expect(typed('de-DE', '71,9')).toEqual([71.9, '71.9'])
  expect(typed('en-US', '71,9')).toEqual([71.9, '71.9'])
  expect(typed('en-US', '0,500')).toEqual([0.5, '0.5'])
  expect(typed('de-DE', '71.9')).toEqual([71.9, '71.9'])
  expect(typed('en-US', '-3.25')).toEqual([-3.25, '-3.25'])
})
