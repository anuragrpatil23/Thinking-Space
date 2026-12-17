import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

// A line that is cut off at the right (`truncate`, `line-clamp-*`) hides what
// leaves its box on every side. With `leading-none` that box is only as tall as
// the letters' size, so the bottoms of g, y and p are sliced off too. The line
// height may come from a parent, so this reads the elements, not the lines.

const src = resolve(__dirname, '../src')
const CUTS = /(?:^|\s)(?:truncate|line-clamp-\d+)(?=\s|$)/
/** A named Tailwind size (`text-sm`) sets a line height as well; ours (`text-label`) do not. */
const LINE_HEIGHT = /(?:^|\s)(?:leading-(\S+)|text-(?:xs|sm|base|lg|xl|\dxl))(?=\s|$)/g

const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
  (entry.isDirectory() ? files(join(folder, entry.name)) : entry.name.endsWith('.tsx') ? [join(folder, entry.name)] : []))

/** Every class an element can have, whatever the conditions around them. */
function classesOf(element: ts.JsxOpeningLikeElement): string {
  const found: string[] = []
  const collect = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) found.push(node.text)
    ts.forEachChild(node, collect)
  }
  const attribute = element.attributes.properties.find(one => one.name?.getText() === 'className')
  if (attribute) collect(attribute)
  return found.join(' ')
}

export function cutRows(name: string, text: string): string[] {
  const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const cut: string[] = []
  const visit = (node: ts.Node, lineHeight: string | null) => {
    let mine = lineHeight
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const element = ts.isJsxElement(node) ? node.openingElement : node
      const classes = classesOf(element)
      const set = [...classes.matchAll(LINE_HEIGHT)]
      if (set.length > 0) mine = set.some(match => match[1] === 'none') ? 'none' : 'other'
      if (mine === 'none' && CUTS.test(classes)) cut.push(`${name}:${source.getLineAndCharacterOfPosition(element.getStart()).line + 1}`)
    }
    ts.forEachChild(node, child => visit(child, mine))
  }
  visit(source, null)
  return cut
}

describe('text that is cut off at the right', () => {
  it('keeps the bottoms of its letters', () => {
    const cut = files(src).flatMap((file) => {
      const text = readFileSync(file, 'utf8')
      return text.includes('leading-none') && CUTS.test(text.replace(/['"`]/g, ' ')) ? cutRows(relative(src, file), text) : []
    })
    expect(cut, 'Use leading-tight or more on these').toEqual([])
  })

  it('is found when the line height comes from a parent', () => {
    expect(cutRows('a.tsx', '<p className="leading-none"><b className="truncate">gyp</b></p>')).toEqual(['a.tsx:1'])
    expect(cutRows('a.tsx', '<p className="leading-none"><b className="truncate leading-4">gyp</b></p>')).toEqual([])
  })
})
