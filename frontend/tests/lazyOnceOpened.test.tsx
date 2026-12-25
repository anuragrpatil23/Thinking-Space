// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { expect, it, vi } from 'vitest'
import { lazyOnceOpenedBlock } from '@/components/lego_blocks/units/lazyOnceOpenedBlock'

it('a closed panel loads nothing; opened, it keeps what was in it through being closed', async () => {
  function Panel({ open }: { open: boolean }) {
    const [born] = useState(() => `made ${++made}`)
    return open ? <p>{born}</p> : null
  }
  let made = 0
  const load = vi.fn(async () => ({ default: Panel }))
  const Lazy = lazyOnceOpenedBlock<{ open: boolean }>(load, ({ open }) => open)

  const { rerender, container } = render(<Lazy open={false} />)
  expect(load).not.toHaveBeenCalled()
  rerender(<Lazy open />)
  await screen.findByText('made 1')
  rerender(<Lazy open={false} />)
  await waitFor(() => expect(container.textContent).toBe(''))
  rerender(<Lazy open />)
  expect(container.textContent).toBe('made 1')
})
