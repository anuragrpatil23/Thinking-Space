// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import MarkdownRenderedBodyBlock from '@/components/lego_blocks/units/MarkdownRenderedBodyBlock'

it('parses a note again only when its text or its renderers change', () => {
  const parse = vi.fn()
  const remarkPlugins = [() => parse]
  const plain = {}
  const bold = { strong: ({ children }: { children?: React.ReactNode }) => <mark>{children}</mark> }
  const view = (text: string, components: object) => (
    <div><MarkdownRenderedBodyBlock remarkPlugins={remarkPlugins} components={components}>{text}</MarkdownRenderedBodyBlock></div>
  )

  const { rerender, container } = render(view('one **two**', plain))
  rerender(view('one **two**', plain))
  rerender(view('one **two**', plain))
  expect(parse).toHaveBeenCalledTimes(1)

  rerender(view('one **three**', plain))
  expect(container.innerHTML).toContain('<strong>three</strong>')
  rerender(view('one **three**', bold))
  expect(container.innerHTML).toContain('<mark>three</mark>')
  expect(parse).toHaveBeenCalledTimes(3)
})
