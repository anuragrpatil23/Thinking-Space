import { memo } from 'react'
import ReactMarkdown, { type Options } from 'react-markdown'

/** A note's markdown, parsed once per change of its text or its renderers.
 *
 *  The viewer around it re-renders for small things (the header sliding away, a
 *  link preview, the save status), and ReactMarkdown re-parses the whole note on
 *  every render it is given: GFM, math, code highlighting. The memo is what
 *  keeps those apart, so every prop passed here must keep its identity between
 *  renders. */
export default memo(function MarkdownRenderedBodyBlock(props: Options) {
  return <ReactMarkdown {...props} />
})
