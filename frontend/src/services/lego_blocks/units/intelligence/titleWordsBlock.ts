// Whether a title a model wrote says anything, in whatever language it wrote it.

/** In every engine the app runs on, but not in the type library it is checked with. */
type SegmenterBlock = new (locale: undefined, options: { granularity: 'word' }) => { segment(text: string): Iterable<{ isWordLike?: boolean }> }

/** Words, also in a language that puts no spaces between them. */
function countWords(text: string): number {
  const { Segmenter } = Intl as unknown as { Segmenter?: SegmenterBlock }
  if (!Segmenter) return text.split(/\s+/).filter(Boolean).length
  let count = 0
  for (const part of new Segmenter(undefined, { granularity: 'word' }).segment(text)) if (part.isWordLike) count += 1
  return count
}

/** Under three words it is a label ("ok", "Bug fix"), not a title. */
export function isTooShortForTitleBlock(text: string): boolean {
  return text.split(/\s+/).length < 3 && countWords(text) < 3
}

/** Letters and digits of any script, to see whether two names are the same. */
export const plainNameBlock = (name: string): string => name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '')
