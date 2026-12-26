// What a person reads names their folder "your folder" and the list of files by its place, not by the code's words.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { expect, it } from 'vitest'

const CODE_WORDS = /\b([Vv]ault|explorer)\b/ // "Explorer" with a capital is the place's own name
/** Where a component keeps words that are shown or spoken. */
const SAID = new Set(['title', 'label', 'description', 'aria-label', 'placeholder', 'show', 'hide'])

const filesIn = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? filesIn(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) ? [join(dir, entry.name)] : [])

function wordsShown(file: string): string[] {
  const text = readFileSync(file, 'utf8')
  if (!CODE_WORDS.test(text)) return []
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const note = (node: ts.Node, words: string) => {
    if (CODE_WORDS.test(words)) found.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${words.trim()}`)
  }
  /** Every piece of text in a value, whichever way it is chosen or put together. */
  const inValue = (node: ts.Node): void => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) note(node, node.text)
    else if (!ts.isCallExpression(node) && !ts.isBinaryExpression(node)) ts.forEachChild(node, inValue)
    else if (ts.isBinaryExpression(node) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.PlusToken].includes(node.operatorToken.kind)) ts.forEachChild(node, inValue)
  }
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) note(node, node.text)
    else if ((ts.isJsxAttribute(node) || ts.isPropertyAssignment(node)) && node.initializer && SAID.has(node.name.getText().replace(/['"]/g, ''))) inValue(node.initializer)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

it('no page says "vault", nor "explorer" for anything but the place of that name', () => {
  expect(['src/components', 'src/pages'].flatMap(filesIn).flatMap(wordsShown)).toEqual([])
})
