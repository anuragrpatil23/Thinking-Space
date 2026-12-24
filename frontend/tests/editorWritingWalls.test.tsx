// @vitest-environment jsdom
import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import CodeMirror from '@uiw/react-codemirror'
import { afterEach, describe, expect, it } from 'vitest'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { EditorView, runScopeHandlers } from '@codemirror/view'
import { history, undo } from '@codemirror/commands'
import { resolveEditorLanguageBlock } from '@/components/lego_blocks/units/editorLanguageBlock'
import { createMarkdownSyntaxHidingExtensionBlock } from '@/components/lego_blocks/units/markdownSyntaxHidingExtensionBlock'
import { markdownLivePreviewBlock } from '@/components/lego_blocks/units/richEditorExtensionsBlock'
import { createMarkdownTaskCheckboxExtensionBlock } from '@/components/lego_blocks/units/markdownTaskCheckboxExtensionBlock'
import { createMarkdownInlineImageExtensionBlock } from '@/components/lego_blocks/units/markdownInlineImageExtensionBlock'
import { smallestChangeBlock } from '@/components/lego_blocks/units/smallestChangeBlock'
import { keepPlaceOnNewValueBlock } from '@/components/lego_blocks/units/keepPlaceOnNewValueBlock'
import { openSlashQueryBlock, pastedPictureBlock, wikilinkQueryBlock } from '@/components/lego_blocks/units/editorOpenQueryBlock'
import { findEditorLinkAtColumnBlock } from '@/components/lego_blocks/units/markdownEditorLinkClickBlock'
import { getEditorCommandBlock } from '@/components/lego_blocks/units/editorCommandsBlock'
import { editorLineEndingsBlock, restoreLineEndingsBlock } from '@/services/lego_blocks/units/lineEndingsBlock'
import { findNoteMatchesBlock } from '@/services/lego_blocks/units/searchHighlightTermsBlock'
import { buildMarkdownTableFromRowsBlock, detectAndParseDelimitedTableBlock, formatMarkdownTableAtSelectionBlock } from '@/services/lego_blocks/units/markdownTableBlock'
import { parsedStateBlock } from './helpers/parsedStateBlock'
import { untilBlock } from './helpers/untilBlock'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const views: EditorView[] = []
afterEach(() => { views.splice(0).forEach(view => view.destroy()); document.body.replaceChildren() })

const LOOK: Extension[] = [
  resolveEditorLanguageBlock('a.md').extension,
  createMarkdownSyntaxHidingExtensionBlock({ isEnabled: () => true }),
  createMarkdownTaskCheckboxExtensionBlock({ isEnabled: () => true }),
  createMarkdownInlineImageExtensionBlock({ getCurrentPath: () => 'notes/a.md' }),
]
/** An editor on `doc`, the cursor where `¦` stands. */
function open(doc: string, more: Extension = []): EditorView {
  const at = Math.max(0, doc.indexOf('¦'))
  const state = parsedStateBlock({ doc: doc.replace('¦', ''), selection: { anchor: at }, extensions: [LOOK, history(), more] })
  const view = new EditorView({ state, parent: document.body })
  views.push(view)
  return view
}
const shown = (view: EditorView) => [...view.contentDOM.querySelectorAll('.cm-line')].map(line => line.textContent)
const withCursor = (view: EditorView) => { const at = view.state.selection.main.head; const doc = view.state.doc.toString(); return `${doc.slice(0, at)}¦${doc.slice(at)}` }
const press = (view: EditorView, key: string) => runScopeHandlers(view, new KeyboardEvent('keydown', { key }), 'editor')
const type = (view: EditorView, text: string) => { for (const char of text) { const { from, to } = view.state.selection.main; view.dispatch({ changes: { from, to, insert: char }, selection: { anchor: from + char.length }, userEvent: 'input.type' }) } }

describe('what a note looks like while written', () => {
  it('keeps every bracket and address that is not hidden behind a link\'s words', () => {
    const view = open('¦\narray[0] and [x] and [^1]\n\nsee <https://a.test/b>\n\n[ref]: https://a.test/c\n\n[words](https://a.test "Title") end\n\n[words][ref] end')
    expect(shown(view).filter(Boolean)).toEqual(['array[0] and [x] and [^1]', 'see https://a.test/b', '[ref]: https://a.test/c', 'words end', expect.stringMatching(/^words.* end$/)])
  })

  it('underlines links and no headings, and strikes, sets and colours the rest as reading does', () => {
    const view = open('¦\n# One\n\nTwo\n---\n\n~~gone~~ and https://a.test/b and [words](https://a.test)\n\n> said\n\n```ts\nlet a = 1\n```\n\n| Head |\n|---|\n| H~2~O |', markdownLivePreviewBlock({ focusProfile: false, currentPathRef: { current: 'a.md' } }))
    /** The styles on these words, from their own element up to the line. */
    const looks = (words: string) => {
      const walk = document.createTreeWalker(view.contentDOM, NodeFilter.SHOW_TEXT)
      while (walk.nextNode()) {
        if (!walk.currentNode.textContent!.includes(words)) continue
        const all: CSSStyleDeclaration[] = []
        for (let el = walk.currentNode.parentElement!; el !== view.contentDOM; el = el.parentElement!) all.push(getComputedStyle(el))
        return { decoration: all.map(one => one.textDecoration).join(' '), weight: all[0].fontWeight, style: all.map(one => one.fontStyle).join(' '), line: walk.currentNode.parentElement!.closest('.cm-line')!.className }
      }
      throw new Error(`${words} is not there`)
    }
    for (const heading of ['One', 'Two', 'Head']) expect(looks(heading).decoration).not.toContain('underline')
    expect(looks('Two').line).toContain('ltm-cm-h2')
    for (const link of ['https://a.test/b', 'words']) expect(looks(link).decoration).toContain('underline')
    expect(looks('gone').decoration).toContain('line-through')
    expect(looks('H~2~O').decoration).not.toContain('line-through')
    expect(looks('said').style).toContain('italic')
    expect(looks('let').line).toContain('ltm-cm-code-line')
  })

  it('draws no checkbox, rule or picture in code, and does outside it', () => {
    const code = '```\n- [ ] not a task\n---\n![[a.png]]\n```'
    const view = open(`¦\n${code}\n\n    - [x] indented code\n\nin \`![[b.png]]\` code`)
    expect(view.contentDOM.querySelectorAll('.ltm-cm-task-checkbox, .ltm-cm-hr, .ltm-cm-inline-image')).toHaveLength(0)
    const plain = open('¦\n- [ ] a task\n  - [x] inside\n\n---\n\n![[a.png]]')
    expect(plain.contentDOM.querySelectorAll('.ltm-cm-task-checkbox')).toHaveLength(2)
    expect(plain.contentDOM.querySelectorAll('.ltm-cm-hr, .ltm-cm-inline-image')).toHaveLength(2)
  })

  it('gets its look when a late parse comes in, with no key pressed', async () => {
    // The grammar arriving later is the same to the marks: a new tree, and not a letter changed
    const grammar = new Compartment()
    const view = new EditorView({ state: EditorState.create({ doc: 'x\n# Late\n- [ ] a **b**', extensions: [grammar.of([]), LOOK.slice(1)] }), parent: document.body })
    views.push(view)
    expect(view.contentDOM.querySelector('.ltm-cm-h1')).toBeNull()
    view.dispatch({ effects: grammar.reconfigure(LOOK[0]) })
    // The parse comes in parts on a busy Mac: the heading can have its look before the last line has
    await untilBlock(() => {
      expect(view.contentDOM.querySelector('.ltm-cm-h1')?.textContent).toBe('Late')
      expect(shown(view)[2]).toBe('-  a b')
    })
  })

  it('ticking a box changes that one mark, and undo gives the text back', () => {
    const doc = '¦\n- [ ] café 😀\n* [X] שלום\n1. [ ] third'
    const view = open(doc)
    const boxes = () => [...view.contentDOM.querySelectorAll<HTMLInputElement>('.ltm-cm-task-checkbox')]
    boxes()[1].click(); boxes()[2].click()
    expect(view.state.doc.toString()).toBe('\n- [ ] café 😀\n* [ ] שלום\n1. [x] third')
    undo(view); undo(view)
    expect(view.state.doc.toString()).toBe(doc.replace('¦', ''))
  })
})

describe('Enter in a list', () => {
  it('continues, renumbers, and leaves it on an empty item, the second as well as the third', () => {
    const enter = (doc: string) => { const view = open(doc); press(view, 'Enter'); return withCursor(view) }
    expect(enter('- a\n- ¦')).toBe('- a\n¦')
    expect(enter('1. a\n2. ¦')).toBe('1. a\n¦')
    expect(enter('- [ ] a\n- [ ] ¦')).toBe('- [ ] a\n¦')
    expect(enter('- a\n- b\n- ¦')).toBe('- a\n- b\n¦')
    expect(enter('9. a¦\n10. b')).toBe('9. a\n10. ¦\n11. b')
    expect(enter('- [x] é😀¦')).toBe('- [x] é😀\n- [ ] ¦')
  })
})

describe('the slash menu', () => {
  const opened = (view: EditorView) => () => (view as unknown as { slash: string | null }).slash
  const withMenu = (doc: string) => {
    let at: number | null = null
    const view = open(doc, EditorView.updateListener.of((update) => { const query = openSlashQueryBlock(update, at); at = query?.from ?? null; Object.assign(update.view, { slash: query?.query ?? null }) }))
    return { view, menu: opened(view) }
  }
  it('opens for a slash being typed, follows the word, and closes after it', () => {
    const { view, menu } = withMenu('text ¦')
    type(view, '/'); expect(menu()).toBe('')
    type(view, 'ta'); expect(menu()).toBe('ta')
    type(view, ' '); expect(menu()).toBeNull()
  })

  it('stays shut when the cursor walks over one, one is pasted, or in code', () => {
    const { view, menu } = withMenu('¦see /table\nnext')
    view.dispatch({ selection: { anchor: 10 } }); expect(menu()).toBeNull()
    view.dispatch({ changes: { from: 10, insert: '\ncd /t' }, selection: { anchor: 16 }, userEvent: 'input.paste' }); expect(menu()).toBeNull()
    const code = withMenu('```\nls ¦\n```'); type(code.view, '/'); expect(code.menu()).toBeNull()
  })

  it('and the note picker, too, is not for code', () => {
    expect(wikilinkQueryBlock(open('see [[No¦').state)?.query).toBe('No')
    expect(wikilinkQueryBlock(open('```\nx = [[1¦\n```').state)).toBeNull()
  })
})

describe('the cursor', () => {
  it('stays on its word when the file changes elsewhere, and the undo of it is whole', () => {
    let set = (_: string) => {}
    let view!: EditorView
    const before = 'first\n\nthe word here\n\nlast'
    function Host() {
      const [value, setValue] = useState(before)
      set = setValue
      return createElement(CodeMirror, { value, extensions: [keepPlaceOnNewValueBlock], onCreateEditor: (made: EditorView) => { view = made } })
    }
    const root = createRoot(document.body.appendChild(document.createElement('div')))
    act(() => root.render(createElement(Host)))
    act(() => view.dispatch({ selection: { anchor: before.indexOf('here') } }))
    act(() => set(before.replace('first', 'a longer first line')))
    expect(withCursor(view)).toBe('a longer first line\n\nthe word ¦here\n\nlast')
    act(() => set('')); act(() => set('new 😀')); act(() => set('new 😁'))
    expect(view.state.doc.toString()).toBe('new 😁')
    act(() => root.unmount())
  })

  it('a formatting button changes only its own place', () => {
    expect(smallestChangeBlock('a b c', 'a **b** c')).toEqual({ from: 2, to: 3, insert: '**b**' })
    for (const [before, after] of [['', 'x'], ['x', ''], ['aa', 'aaa'], ['aaa', 'aa'], ['😀', '😁'], ['a😀b', 'a😁b'], ['😀😀', '😀'], ['\u{1F600}', '\u{1FA00}'], ['same', 'same']]) {
      const { from, to, insert } = smallestChangeBlock(before, after)
      expect(before.slice(0, from) + insert + before.slice(to)).toBe(after)
      expect(insert).not.toMatch(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/)
    }
  })

  it('a list or quote on an empty first line does not add a line', () => {
    const patch = getEditorCommandBlock('quote')!.patch
    expect(patch('\nabc', 0, 0).value).toBe('> \nabc')
    expect(patch('a\n\nb', 2, 2).value).toBe('a\n> \nb')
    expect(patch('a\nb', 2, 3).value).toBe('a\n> b')
  })
})

describe('the file\'s line ends', () => {
  const write = (file: string, change: (text: string) => string) => restoreLineEndingsBlock(file, change(editorLineEndingsBlock(file)))
  it('are kept, and new lines get the usual one', () => {
    for (const file of ['a\r\nb\r\n', 'a\nb\r\nc\n', 'a\rb', '\r\n', 'a\n', '', 'a\r\n\r\n\r\nb']) expect(write(file, text => text)).toBe(file)
    expect(write('a\r\nb\r\nc\r\n', text => text.replace('b', 'b\nnew'))).toBe('a\r\nb\r\nnew\r\nc\r\n')
    expect(write('a\nb\r\nc\r\nd\n', text => text.replace('c', 'C'))).toBe('a\nb\r\nC\r\nd\n')
    expect(write('a\r\nb\nc', text => text.replace('a\n', ''))).toBe('b\nc')
    expect(write('a\r\nb', () => '')).toBe('')
    expect(write('a\nb', text => `${text}\nc`)).toBe('a\nb\nc')
  })
})

describe('a paste', () => {
  const data = (parts: Record<string, string>, hasPicture = true) => ({ getData: (kind: string) => parts[kind] ?? '', items: hasPicture ? [{ kind: 'file', type: 'image/png', getAsFile: () => new File(['x'], 'x.png', { type: 'image/png' }) }] : [] }) as never
  it('of cells or of text from Word is text, not the picture sent beside it', () => {
    expect(pastedPictureBlock(data({ 'text/plain': 'a\tb', 'text/html': '<table>' }))).toBeNull()
    expect(pastedPictureBlock(data({}))).not.toBeNull()
    expect(pastedPictureBlock(data({ 'text/html': '<img src="x">' }))).not.toBeNull()
    expect(pastedPictureBlock(data({ 'text/plain': 'Screenshot.png' }))).not.toBeNull()
    expect(pastedPictureBlock(data({ 'text/plain': 'x' }, false))).toBeNull()
  })

  it('as a table keeps inch marks, bars and rows', () => {
    expect(detectAndParseDelimitedTableBlock('name\tsize\npipe\t5" wide\nrod\t3" wide\ncap\t"a ""b"" c"')?.rows).toEqual([['name', 'size'], ['pipe', '5" wide'], ['rod', '3" wide'], ['cap', 'a "b" c']])
    expect(buildMarkdownTableFromRowsBlock([['a|b', 'c'], ['1', 'x\\|y']]).split('\n').map(line => line.replace(/ +/g, ' '))).toEqual(['| a\\|b | c |', expect.any(String), '| 1 | x\\|y |'])
  })
})

describe('tidying a table', () => {
  it('leaves it in its list or quote, and keeps a bar that is text', () => {
    const tidy = (text: string) => formatMarkdownTableAtSelectionBlock(text, text.indexOf('b'), text.indexOf('b')).value
    expect(tidy('- x\n\n  |a|b|\n  |---|---|\n  |1|2|')).toBe('- x\n\n  | a | b |\n  | - | - |\n  | 1 | 2 |')
    expect(tidy('> |a|b|\n> |---|---|\n> |1|2|')).toBe('> | a | b |\n> | - | - |\n> | 1 | 2 |')
    expect(tidy('a|b\n---|---\n1|x\\|').split('\n')[2]).toMatch(/^\| 1 \| x\\\| +\|$/)
  })
})

describe('links and finding', () => {
  it('a link with a percent sign, brackets or a title opens what it names', () => {
    const at = (text: string) => findEditorLinkAtColumnBlock(text, 2)?.target
    expect(at('[a](50%.md)')).toBe('50%.md')
    expect(at('[a](https://w.test/A_(b))')).toBe('https://w.test/A_(b)')
    expect(at('[a](https://w.test "T")')).toBe('https://w.test')
    expect(at('https://w.test/A_(b), then')).toBe('https://w.test/A_(b),')
    expect(at('[a](my%20note.md)')).toBe('my note.md')
  })

  it('finds words after a letter that grows in lower case', () => {
    expect(findNoteMatchesBlock('İİ Word', { mode: 'literal', text: 'word' })).toEqual([{ from: 3, to: 7 }])
    expect(findNoteMatchesBlock('İ ÉTÉ', { mode: 'literal', text: 'été' })).toEqual([{ from: 2, to: 5 }])
  })
})
