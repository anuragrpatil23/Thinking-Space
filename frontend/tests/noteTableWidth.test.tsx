// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import MarkdownTextBlock from '@/components/lego_blocks/units/ui/MarkdownTextBlock'

const css = readFileSync(join(__dirname, '../src/themes/note-width.css'), 'utf-8')
afterEach(() => { cleanup(); document.head.innerHTML = ''; document.body.innerHTML = '' })

// The page itself is looked at with `npm run look` (docs/workflows/see-it-on-screen.md): nothing is laid out here.
it('a table in a note is as wide as its content, at least the column of words', () => {
  document.head.innerHTML = `<style>${css}</style>`
  document.body.innerHTML = `<section data-note-column style="--note-column: 680px"><div class="prose" data-markdown-nav-root><p>Words</p><div id="table"><table></table></div><table id="plain"></table></div></section>`
  for (const id of ['table', 'plain']) {
    const style = getComputedStyle(document.getElementById(id)!)
    expect([style.width, style.minWidth.includes('100%')]).toEqual(['fit-content', true])
  }
  expect(getComputedStyle(document.querySelector('p')!).width).not.toBe('fit-content')
})

it('and in a personal tab’s text it is not pulled over a wide panel', () => {
  render(<MarkdownTextBlock text={'| Planet | Moons |\n|---|---|\n| Mars | 2 |'} />)
  const { classList } = document.querySelector('table')!
  expect(classList.contains('w-full')).toBe(false)
  expect([...classList].some(name => name.startsWith('min-w-[min(100%'))).toBe(true)
})
