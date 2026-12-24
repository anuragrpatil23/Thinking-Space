// Code colours for a CodeMirror box: the same `--ltm-hl-*` tokens a note's code
// blocks use (styles/reading.css), so they change with light and dark. CodeMirror's own
// `defaultHighlightStyle` is for a light page only: its keywords are too dark to
// read in dark mode.
import { HighlightStyle } from '@codemirror/language'
import { tags } from '@lezer/highlight'

export const EDITOR_SYNTAX_COLOURS_BLOCK = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.typeName, tags.bool, tags.null], color: 'hsl(var(--ltm-hl-keyword))' },
  { tag: [tags.string, tags.special(tags.string)], color: 'hsl(var(--ltm-hl-string))' },
  { tag: tags.number, color: 'hsl(var(--ltm-hl-number))' },
  { tag: tags.standard(tags.name), color: 'hsl(var(--ltm-hl-title))' },
  { tag: tags.comment, color: 'hsl(var(--ltm-hl-meta))', fontStyle: 'italic' },
])
