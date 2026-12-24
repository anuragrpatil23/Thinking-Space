// Code colours for a CodeMirror box: the same `--ltm-hl-*` tokens a note's code
// blocks use (styles/reading.css), so they change with light and dark. CodeMirror's own
// `defaultHighlightStyle` is for a light page only: its keywords are too dark to
// read in dark mode, and it underlines headings.
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { Prec, type Extension } from '@codemirror/state'
import { tags } from '@lezer/highlight'

export const EDITOR_SYNTAX_COLOURS_BLOCK = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.typeName, tags.bool, tags.null], color: 'hsl(var(--ltm-hl-keyword))' },
  { tag: [tags.string, tags.special(tags.string)], color: 'hsl(var(--ltm-hl-string))' },
  { tag: tags.number, color: 'hsl(var(--ltm-hl-number))' },
  { tag: tags.standard(tags.name), color: 'hsl(var(--ltm-hl-title))' },
  { tag: tags.comment, color: 'hsl(var(--ltm-hl-meta))', fontStyle: 'italic' },
])

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace'
const PLAIN = 'inherit'
const STRONG = 'hsl(var(--foreground))'

// A note being written, in the look it is read in (`.prose` in styles/reading.css). What reading does not
// colour is said to be plain here, or the dark theme's own style (red headings, grey links) shows through.
const MARKDOWN_LOOK = HighlightStyle.define([
  {
    tag: [
      tags.meta, tags.processingInstruction, tags.contentSeparator, tags.url, tags.link, tags.list, tags.name, tags.labelName,
      tags.literal, tags.character, tags.escape, tags.operator, tags.punctuation, tags.atom, tags.monospace, tags.invalid,
    ],
    color: PLAIN,
  },
  { tag: tags.quote, color: 'hsl(var(--muted-foreground))', fontStyle: 'italic' },
  { tag: tags.heading, color: STRONG, fontWeight: '600' },
  { tag: tags.heading1, color: STRONG, fontWeight: '700' },
  { tag: tags.strong, color: STRONG, fontWeight: '600' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.monospace, fontFamily: MONO },
  { tag: [tags.keyword, tags.operatorKeyword, tags.typeName, tags.bool, tags.null], color: 'hsl(var(--ltm-hl-keyword))' },
  { tag: [tags.string, tags.special(tags.string), tags.regexp], color: 'hsl(var(--ltm-hl-string))' },
  { tag: tags.number, color: 'hsl(var(--ltm-hl-number))' },
  { tag: [tags.function(tags.definition(tags.variableName)), tags.standard(tags.name), tags.className, tags.tagName], color: 'hsl(var(--ltm-hl-title))' },
  { tag: [tags.propertyName, tags.attributeName], color: 'hsl(var(--ltm-hl-attr))' },
  { tag: tags.comment, color: 'hsl(var(--ltm-hl-meta))', fontStyle: 'italic' },
])

/** Before the editor's own light and dark styles, which it takes the place of. */
export const EDITOR_MARKDOWN_LOOK_BLOCK: Extension = Prec.high(syntaxHighlighting(MARKDOWN_LOOK))
