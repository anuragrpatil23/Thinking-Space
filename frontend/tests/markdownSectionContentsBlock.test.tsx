// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MarkdownSectionContentsBlock, { markdownReadingLineBlock } from '@/components/lego_blocks/integrations/MarkdownSectionContentsBlock'

describe('markdownReadingLineBlock', () => {
  it('is a third of the way down, and meets the end of the note', () => {
    expect(markdownReadingLineBlock({ scrollTop: 0, scrollHeight: 3000, clientHeight: 600 })).toBe(200)
    expect(markdownReadingLineBlock({ scrollTop: 2000, scrollHeight: 3000, clientHeight: 600 })).toBe(200)
    expect(markdownReadingLineBlock({ scrollTop: 2200, scrollHeight: 3000, clientHeight: 600 })).toBe(400)
    expect(markdownReadingLineBlock({ scrollTop: 2400, scrollHeight: 3000, clientHeight: 600 })).toBe(600)
    expect(markdownReadingLineBlock({ scrollTop: 0, scrollHeight: 500, clientHeight: 600 })).toBe(200)
  })
})

describe('the Contents list', () => {
  const CONTENT = '# Note\n\n## One\n\n### Looks\n\n## Two\n\n## Three\n'
  const TOPS = { One: 100, Looks: 300, Two: 1500, Three: 1700 }
  let container: HTMLDivElement
  let scrollTop = 0

  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => { run(0); return 0 })
    scrollTop = 0
    container = document.body.appendChild(document.createElement('div'))
    Object.defineProperties(container, {
      scrollTop: { get: () => scrollTop }, clientHeight: { value: 600 }, scrollHeight: { value: 1900 },
    })
  })
  afterEach(() => { cleanup(); container.remove(); vi.unstubAllGlobals() })

  const marked = () => document.querySelector('[aria-current="location"]')?.textContent
  const scrollTo = (top: number) => act(() => { scrollTop = top; fireEvent.scroll(container) })

  function open() {
    const onSelectHeading = vi.fn()
    render(<MarkdownSectionContentsBlock content={CONTENT} container={container} stripRef={{ current: null }} onSelectHeading={onSelectHeading} />)
    fireEvent.click(screen.getByText('Contents'))
    // The headings of the note, under the ids the list itself uses.
    for (const title of Object.keys(TOPS) as Array<keyof typeof TOPS>) {
      fireEvent.click(screen.getByText(title))
      const heading = container.appendChild(document.createElement('h2'))
      heading.dataset.markdownHeadingId = onSelectHeading.mock.lastCall![0].id
      heading.getBoundingClientRect = () => ({ top: TOPS[title] - scrollTop }) as DOMRect
    }
    fireEvent.wheel(container)
  }

  it('marks the heading where a click on it lands', () => {
    open()
    scrollTo(100) // "Looks" is 200px down, a third of the window
    expect(marked()).toBe('aLooks')
    scrollTo(60)
    expect(marked()).toBe('1One')
  })

  it('keeps the mark on the clicked heading at the end of the note, until the person scrolls', () => {
    open()
    fireEvent.click(screen.getByText('Two'))
    scrollTo(1300) // as far as it goes; "Three" is in sight as well
    expect(marked()).toBe('2Two')
    fireEvent.wheel(container)
    scrollTo(1299)
    expect(marked()).toBe('3Three')
  })
})
