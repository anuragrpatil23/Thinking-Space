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

/** A form as a tab writes one: what Save gets. */
function Form({ onSave, start = null, ...field }: { onSave: (value: number | null) => void; start?: number | null; step?: number; min?: number; max?: number }) {
  const [value, setValue] = useState<number | null>(start)
  return <form onSubmit={(event) => { event.preventDefault(); onSave(value) }}><NumberFieldBlock label="Weight" value={value} onChange={setValue} {...field} /></form>
}

it('keeps the figure that was typed where it is on the step already', () => {
  for (const [words, step] of [['70.1', 0.1], ['0.3', 0.1], ['1.15', 0.05], ['12', 1], ['0.0003', 0.0001]] as const) {
    const given: Array<number | null> = []
    function Page() {
      const [value, setValue] = useState<number | null>(null)
      return <NumberFieldBlock label="Weight" step={step} value={value} onChange={(next) => { given.push(next); setValue(next) }} />
    }
    render(<Page />)
    const field = screen.getByLabelText('Weight') as HTMLInputElement
    fireEvent.change(field, { target: { value: words } })
    fireEvent.blur(field)
    expect(given[given.length - 1]).toBe(Number(words))
    expect(field.value).toBe(words)
    cleanup()
  }
})

it('a figure between two steps goes to the nearest, without stray digits', () => {
  render(<Form onSave={() => {}} step={0.1} />)
  const field = screen.getByLabelText('Weight') as HTMLInputElement
  fireEvent.change(field, { target: { value: '70.12' } })
  fireEvent.blur(field)
  expect(field.value).toBe('70.1')
})

it('Enter saves what leaving the field would: never less than the least', () => {
  let saved: number | null = null
  render(<Form onSave={(value) => { saved = value }} min={0} />)
  const field = screen.getByLabelText('Weight') as HTMLInputElement
  fireEvent.change(field, { target: { value: '-5' } })
  // A browser sends the form after Enter was heard in the field
  if (fireEvent.keyDown(field, { key: 'Enter' })) fireEvent.submit(field.form!)
  expect(saved).toBe(0)
})
