import { syntaxTree } from '@codemirror/language'
import type { SyntaxNode } from '@lezer/common'
import type { EditorState, Extension } from '@codemirror/state'
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view'

// Live-preview phase 2 (CM6 decoration model): markdown formatting *reads* as
// a document — headings get real sizes, **bold** shows bold, [links](url)
// show just their styled text — while the markdown itself never changes.
// Styling marks apply everywhere; syntax markers hide only on lines the
// cursor isn't touching (per-line reveal, the Obsidian behavior). Driven by
// the Lezer markdown tree lang-markdown already maintains, so cost is
// proportional to the viewport, not the document.

const LINE_CLASS_BLOCK: Record<string, string> = {
  ATXHeading1: 'ltm-cm-h1',
  ATXHeading2: 'ltm-cm-h2',
  ATXHeading3: 'ltm-cm-h3',
  ATXHeading4: 'ltm-cm-h4',
  ATXHeading5: 'ltm-cm-h5',
  ATXHeading6: 'ltm-cm-h6',
  SetextHeading1: 'ltm-cm-h1',
  SetextHeading2: 'ltm-cm-h2',
  FencedCode: 'ltm-cm-code-line',
  CodeBlock: 'ltm-cm-code-line',
}

const hiddenMarkDecorationBlock = Decoration.replace({})
// iA-Writer marker mode: markers stay in place at low opacity instead of being
// replaced. Cheaper than hiding (a mark, not a replace) and — because it never
// depends on cursor position — text never reflows as the caret moves lines.
const dimmedMarkDecorationBlock = Decoration.mark({ class: 'ltm-cm-syntax-mark' })
const boldMarkBlock = Decoration.mark({ class: 'ltm-cm-strong' })
const italicMarkBlock = Decoration.mark({ class: 'ltm-cm-em' })
const strikeMarkBlock = Decoration.mark({ class: 'ltm-cm-strike' })
const inlineCodeMarkBlock = Decoration.mark({ class: 'ltm-cm-inline-code' })
const linkTextMarkBlock = Decoration.mark({ class: 'ltm-cm-link' })
const quoteMarkBlock = Decoration.mark({ class: 'ltm-cm-quote-mark' })

/** Theme for the live-preview classes — pairs with the plugin below. */
export const markdownSyntaxHidingThemeBlock: Extension = EditorView.baseTheme({
  '.ltm-cm-h1': { fontSize: 'var(--heading-1, 1.5em)', fontWeight: '700', lineHeight: '1.35' },
  '.ltm-cm-h2': { fontSize: 'var(--heading-2, 1.3em)', fontWeight: '600', lineHeight: '1.35' },
  '.ltm-cm-h3': { fontSize: 'var(--heading-3, 1.15em)', fontWeight: '600', lineHeight: '1.4' },
  '.ltm-cm-h4': { fontSize: '1.05em', fontWeight: '600' },
  '.ltm-cm-h5': { fontSize: '1em', fontWeight: '600' },
  '.ltm-cm-h6': { fontSize: '1em', fontWeight: '600', opacity: '0.8' },
  '.ltm-cm-strong': { fontWeight: '600' },
  '.ltm-cm-em': { fontStyle: 'italic' },
  '.ltm-cm-strike': { textDecoration: 'line-through' },
  '.ltm-cm-code-line': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace', fontSize: '0.92em' },
  '.ltm-cm-inline-code': {
    fontSize: '0.92em',
    borderRadius: '4px',
    padding: '0.08em 0.3em',
    backgroundColor: 'hsl(var(--muted) / 0.55)',
  },
  '.ltm-cm-link': {
    color: 'hsl(var(--primary))',
    textDecoration: 'underline',
    textUnderlineOffset: '2px',
    textDecorationColor: 'hsl(var(--primary) / 0.4)',
  },
  // The colours of a heading or a quote are on elements inside the link's
  '.ltm-cm-link span': { color: 'inherit' },
  '.ltm-cm-quote-mark': { opacity: '0.4' },
  '.ltm-cm-syntax-mark': { opacity: '0.35' },
  // A line being underlined by a lone `-` the cursor is on: the start of a
  // list item, not a heading yet. The line class is outside every highlight
  // span, so it can undo their heading look.
  '.cm-line.ltm-cm-setext-pending, .cm-line.ltm-cm-setext-pending *': {
    fontWeight: 'inherit !important',
    textDecoration: 'none !important',
  },
})

/** How markdown syntax markers are treated on lines the cursor isn't touching.
 *  - `'hide'` — markers are replaced away (Obsidian live preview, the default).
 *  - `'dim'`  — markers stay visible at reduced opacity (iA Writer). */
export type SyntaxMarkerModeBlock = 'hide' | 'dim'

/** Markdown's grammar calls any `[words]` a link, also `array[0]` and `[x]`. Without an address
 *  nor `[[ ]]` around it, it is read as it stands, brackets and all. */
function isShownAsLinkBlock(state: EditorState, link: SyntaxNode): boolean {
  if (link.name !== 'Link') return true
  return link.getChild('URL') !== null || link.getChild('LinkLabel') !== null
    || (state.sliceDoc(Math.max(0, link.from - 1), link.from) === '[' && state.sliceDoc(link.to, link.to + 1) === ']')
}

/** The look of whole lines: a heading's, or code's. */
function lineClassBlock(state: EditorState, node: { name: string; to: number }, cursorLines: ReadonlySet<number>): string | undefined {
  if (node.name === 'SetextHeading2') {
    // Markdown reads a paragraph line over a lone `-` as a heading, so
    // typing "- " under a line flashes it into one until the item has
    // text. While the cursor is on that `-`, leave the lines as text;
    // the file is untouched, and a `-` left there still reads as Markdown says.
    const underline = state.doc.lineAt(node.to)
    if (underline.text.trim() === '-' && cursorLines.has(underline.number)) return 'ltm-cm-setext-pending'
  }
  return LINE_CLASS_BLOCK[node.name]
}

interface SyntaxHidingOptionsBlock {
  isEnabled: () => boolean
  /** Read per decoration pass so a profile switch applies without a remount.
   *  Defaults to `'hide'` — existing callers keep their behavior. */
  markerMode?: () => SyntaxMarkerModeBlock
}

export function createMarkdownSyntaxHidingExtensionBlock(
  options: SyntaxHidingOptionsBlock,
): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet

      constructor(view: EditorView) {
        this.decorations = this.build(view)
      }

      update(update: ViewUpdate) {
        // A long note is parsed in steps: the marks of a part come when its parse does
        if (update.docChanged || update.viewportChanged || update.selectionSet || syntaxTree(update.startState) !== syntaxTree(update.state)) {
          this.decorations = this.build(update.view)
        }
      }

      private build(view: EditorView): DecorationSet {
        if (!options.isEnabled()) return Decoration.none

        const cursorLines = new Set<number>()
        for (const range of view.state.selection.ranges) {
          const fromLine = view.state.doc.lineAt(range.from).number
          const toLine = view.state.doc.lineAt(range.to).number
          for (let n = fromLine; n <= toLine; n++) cursorLines.add(n)
        }
        const onCursorLine = (pos: number): boolean =>
          cursorLines.has(view.state.doc.lineAt(pos).number)

        // Dim mode shows every marker at all times, so the per-line reveal
        // (and the reflow it causes) drops out entirely.
        const dimMarkers = (options.markerMode?.() ?? 'hide') === 'dim'
        const markerDecoBlock = dimMarkers ? dimmedMarkDecorationBlock : hiddenMarkDecorationBlock
        const skipMarker = (pos: number): boolean => !dimMarkers && onCursorLine(pos)

        // Collect first (tree iteration order isn't strictly sorted across
        // overlapping mark/replace ranges), then feed a sorted builder.
        const marks: Array<{ from: number; to: number; deco: Decoration }> = []
        const lineDecos: Array<{ at: number; cls: string }> = []

        for (const { from, to } of view.visibleRanges) {
          syntaxTree(view.state).iterate({
            from,
            to,
            enter: (node) => {
              const lineClass = lineClassBlock(view.state, node, cursorLines)
              if (lineClass) {
                // Only the lines in view: a block of code can be the whole file
                const last = view.state.doc.lineAt(Math.min(node.to, to)).number
                for (let n = view.state.doc.lineAt(Math.max(node.from, from)).number; n <= last; n++) lineDecos.push({ at: view.state.doc.line(n).from, cls: lineClass })
                return
              }
              switch (node.name) {
                case 'StrongEmphasis':
                  marks.push({ from: node.from, to: node.to, deco: boldMarkBlock })
                  return
                case 'Emphasis':
                  marks.push({ from: node.from, to: node.to, deco: italicMarkBlock })
                  return
                case 'Strikethrough':
                  marks.push({ from: node.from, to: node.to, deco: strikeMarkBlock })
                  return
                case 'InlineCode':
                  marks.push({ from: node.from, to: node.to, deco: inlineCodeMarkBlock })
                  return
                case 'Link': {
                  // Style the visible text; URL + brackets hide via marks below.
                  if (!isShownAsLinkBlock(view.state, node.node)) return
                  marks.push({ from: node.from, to: node.to, deco: linkTextMarkBlock })
                  return
                }
                case 'QuoteMark':
                  marks.push({ from: node.from, to: node.to, deco: quoteMarkBlock })
                  return
                case 'HeaderMark': {
                  if (skipMarker(node.from)) return
                  // Hide `##` plus the following space. Dim mode keeps the
                  // space at full width so the heading text stays put.
                  const after = view.state.doc.sliceString(node.to, node.to + 1)
                  marks.push({
                    from: node.from,
                    to: !dimMarkers && after === ' ' ? node.to + 1 : node.to,
                    deco: markerDecoBlock,
                  })
                  return
                }
                case 'EmphasisMark':
                case 'StrikethroughMark':
                case 'CodeMark': {
                  if (skipMarker(node.from)) return
                  marks.push({ from: node.from, to: node.to, deco: markerDecoBlock })
                  return
                }
                case 'LinkMark': {
                  const parent = node.node.parent
                  if (skipMarker(node.from) || !parent || parent.name === 'LinkReference' || !isShownAsLinkBlock(view.state, parent)) return
                  marks.push({ from: node.from, to: node.to, deco: markerDecoBlock })
                  return
                }
                case 'LinkTitle':
                case 'URL': {
                  // An address is hidden behind a link's words; in `<https://…>` and `[1]: https://…` it is the words
                  const parent = node.node.parent?.name
                  if (node.name === 'URL' && parent !== 'Link' && parent !== 'Image' && parent !== 'LinkReference') marks.push({ from: node.from, to: node.to, deco: linkTextMarkBlock })
                  if (skipMarker(node.from) || (parent !== 'Link' && parent !== 'Image')) return
                  if (dimMarkers) {
                    // iA shows the whole `[text](url)`; dim the URL in place
                    // rather than padding out to swallow the parens.
                    marks.push({ from: node.from, to: node.to, deco: dimmedMarkDecorationBlock })
                    return
                  }
                  // Hide the (url) part of [text](url); the parens are LinkMarks…
                  // except they aren't in all grammar versions, so pad to cover
                  // an immediately-surrounding ( ) pair when present.
                  let hideFrom = node.from
                  let hideTo = node.to
                  if (/[( ]/.test(view.state.doc.sliceString(node.from - 1, node.from))) hideFrom -= 1
                  if (view.state.doc.sliceString(node.to, node.to + 1) === ')') hideTo += 1
                  marks.push({ from: hideFrom, to: hideTo, deco: hiddenMarkDecorationBlock })
                  return
                }
                default:
                  return
              }
            },
          })
        }

        const combined: Array<{ from: number; to: number; deco: Decoration }> = [
          ...lineDecos.map((entry) => ({ from: entry.at, to: entry.at, deco: Decoration.line({ class: entry.cls }) })),
          ...marks,
        ]
        return Decoration.set(combined.map(entry => entry.deco.range(entry.from, entry.to)), true)
      }
    },
    { decorations: (instance) => instance.decorations },
  )
  return [plugin, markdownSyntaxHidingThemeBlock]
}
