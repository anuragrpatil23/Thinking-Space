// @vitest-environment jsdom
// A note opened over a tab's page: how it opens, and that the page hears when that note is saved.
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useReadVaultFileBlock } from '@/components/kit/DocumentKit'
import { MarkdownViewerProvider } from '@/components/orchestrators/MarkdownViewerOrch'

// The document in the sheet, down to what it is given: pressing it is a save.
vi.mock('@/components/lego_blocks/integrations/MarkdownDocumentLazyBlock', () => ({
  default: ({ path, initialMode, typographyProfile, onSaved, onOpenPath }: { path: string; initialMode: string; typographyProfile?: string; onSaved?: (result: object) => void; onOpenPath: (path: string) => void }) => (
    <>
      <button type="button" onClick={() => onSaved?.({ output_path: path, revision_path: null })}>{`${path} ${initialMode}${typographyProfile === 'focus' ? ' writing' : ''}`}</button>
      <button type="button" onClick={() => onOpenPath('linked.md')}>a link in it</button>
    </>
  ),
}))

let readFile: ReturnType<typeof useReadVaultFileBlock>
const Page = () => { readFile = useReadVaultFileBlock(); return null }
const press = (name: string) => act(() => screen.getByRole('button', { name }).click())

afterEach(cleanup)

describe('a note opened over the page', () => {
  it('opens to read, to edit, or on the writing page', () => {
    render(<MarkdownViewerProvider><Page /></MarkdownViewerProvider>)
    act(() => readFile('a.md'))
    expect(screen.getByText('a.md view')).toBeTruthy()
    act(() => readFile('b.md', { mode: 'edit' }))
    expect(screen.getByText('b.md edit')).toBeTruthy()
    act(() => readFile('c.md', { mode: 'edit', writing: true }))
    expect(screen.getByText('c.md edit writing')).toBeTruthy()
  })

  it('tells the page of each save of that note, and of no other', () => {
    const saved = vi.fn()
    render(<MarkdownViewerProvider><Page /></MarkdownViewerProvider>)
    act(() => readFile('a.md', { onSaved: saved }))
    press('a.md view')
    press('a.md view')
    expect(saved).toHaveBeenCalledTimes(2)
    press('a link in it')
    press('linked.md view')
    act(() => readFile('b.md'))
    press('b.md view')
    expect(saved).toHaveBeenCalledTimes(2)
  })
})
