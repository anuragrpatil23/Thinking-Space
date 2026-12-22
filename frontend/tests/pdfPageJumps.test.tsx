// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePdfPageJumpsBlock } from '@/components/lego_blocks/hooks/shared/usePdfPageJumpsBlock'

// A reader inside a tab's page goes to a page by scrolling itself. `scrollIntoView` moved the
// page around it too, and took its title off an iPad's screen (2026-12-22).

afterEach(() => { document.body.innerHTML = '' })

describe('going to a page of a PDF', () => {
  it('scrolls the reader’s own pane and nothing outside it', () => {
    document.body.innerHTML = '<div id="page" style="overflow-y:auto"><div id="reader" style="overflow-y:auto"><div><div id="p3" style="scroll-margin-top:12px"></div></div></div></div>'
    const [page, reader, third] = ['page', 'reader', 'p3'].map(id => document.getElementById(id)!)
    const inner = vi.fn(); const outer = vi.fn(); const into = vi.fn()
    Object.assign(reader, { scrollTo: inner }); Object.assign(page, { scrollTo: outer }); Object.assign(third, { scrollIntoView: into })
    reader.scrollTop = 100
    reader.getBoundingClientRect = () => ({ top: 200 }) as DOMRect
    third.getBoundingClientRect = () => ({ top: 900 }) as DOMRect
    const { result } = renderHook(() => usePdfPageJumpsBlock({ path: 'a.pdf', numPages: 0, pageRefs: { current: new Map([[3, third as HTMLDivElement]]) }, setPageNumber: () => undefined }))
    result.current(3, true)
    expect(inner).toHaveBeenCalledWith({ top: 100 + 900 - 200 - 12, behavior: 'auto' })
    expect(outer).not.toHaveBeenCalled()
    expect(into).not.toHaveBeenCalled()
  })
})
