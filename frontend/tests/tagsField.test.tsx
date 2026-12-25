// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it } from 'vitest'
import { TagsFieldBlock } from '@/kit/UIKit'

afterEach(cleanup)

function Tags() {
  const [tags, setTags] = useState(['oak'])
  return <><TagsFieldBlock label="Tags" value={tags} onChange={setTags} /><output>{tags.join('|')}</output></>
}

it('tags pasted with commas between them are each a tag, and none twice', () => {
  render(<Tags />)
  const field = screen.getByLabelText('Tags')
  fireEvent.change(field, { target: { value: 'Oak, pine , birch' } })
  fireEvent.blur(field)
  expect(screen.getByRole('status').textContent).toBe('oak|pine|birch')
  fireEvent.change(field, { target: { value: ' ,' } })
  expect(screen.getByRole('status').textContent).toBe('oak|pine|birch')
})
