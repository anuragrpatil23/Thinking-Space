// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DocumentFailedBlock, DocumentProblemBlock } from '@/components/lego_blocks/units/DocumentStateBlock'

afterEach(cleanup)

describe('how an open file says that something went wrong', () => {
  it('leads with our own sentence, and puts what to do under it', () => {
    render(<DocumentFailedBlock what="This PDF" message="This PDF could not be opened. The file is damaged. Try again." />)
    expect(screen.getByText('This PDF could not be opened')).toBeTruthy()
    expect(screen.getByText('The file is damaged. Try again.')).toBeTruthy()
  })

  it("keeps a system's message as the reason, whole", () => {
    render(<DocumentFailedBlock what="This note" message="EACCES: permission denied, open 'a.b.md'" />)
    expect(screen.getByText('This note could not be opened')).toBeTruthy()
    // In a person's words, with the system's own kept for whoever hovers.
    expect(screen.getByText(/does not let Thinking Space open it/).title).toBe("EACCES: permission denied, open 'a.b.md'")
  })

  it('offers the version on disk only when there is one, and is not there when nothing is wrong', () => {
    const load = vi.fn()
    const { rerender, container } = render(<DocumentProblemBlock message="This file changed on disk." onLoadLatest={load} />)
    fireEvent.click(screen.getByRole('button', { name: 'Load latest file version' }))
    expect(load).toHaveBeenCalledOnce()
    rerender(<DocumentProblemBlock message="The disk is full." />)
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<DocumentProblemBlock message={null} />)
    expect(container.childElementCount).toBe(0)
  })
})
