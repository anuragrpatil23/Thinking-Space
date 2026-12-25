// The fields of a note, written again with what the person wrote around them: a comment, a list on one line, a quote.
// YAML is read into values, and a comment is no value: written back from the values alone it was gone (2026-12-25).
import yaml from 'js-yaml'

import { restoreLineEndingsBlock } from '@/services/lego_blocks/units/lineEndingsBlock'
import { frontmatterBlockToYamlText, splitFrontmatter, YAML_AS_WRITTEN_BLOCK } from '@/services/lego_blocks/units/frontmatterTextBlock'

const read = (text: string): unknown => {
  try { return yaml.load(text, { schema: YAML_AS_WRITTEN_BLOCK }) } catch { return undefined }
}
const isSame = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other)

/** Each field's own lines, and the comments above it; under '' what stands after the last field. */
function linesByField(yamlText: string): Map<string, { above: string[]; own: string[] }> {
  const fields = new Map<string, { above: string[]; own: string[] }>()
  let above: string[] = []
  let own: string[] | null = null
  for (const line of yamlText.split('\n')) {
    // A comment or an empty line inside a field's own lines goes with that field once more of it follows.
    if (/^(#.*|\s*)$/.test(line)) { above.push(line); continue }
    const name = /^\s/.test(line) || /^- /.test(line) ? null : Object.keys((read(`${line.split(/:(?:\s|$)/)[0]}: 1`) ?? {}) as object)[0]
    if (name === null || name === undefined) {
      own?.push(...above, line)
    } else {
      own = [line]
      fields.set(name, { above, own })
    }
    above = []
  }
  fields.set('', { above, own: [] })
  return fields
}

/** The comment after a field's value, on a field of one line: ` # why`. */
function commentBeside(name: string, own: string[], value: unknown): string {
  if (own.length !== 1) return ''
  for (let at = own[0].indexOf(' #'); at >= 0; at = own[0].indexOf(' #', at + 1)) {
    if (isSame((read(own[0].slice(0, at)) as Record<string, unknown> | undefined)?.[name], value)) return own[0].slice(own[0].slice(0, at).trimEnd().length)
  }
  return ''
}

/**
 * `next`, a note as it is about to be written, with every field that still says the same as in `before` in the words
 * it had there, the comments where they stood (also beside a value that changed), and the file's own line ends. Should the two not say the same in the end, `next` as it is.
 */
export function keepWrittenFrontmatterBlock(before: string, next: string): string {
  const [old, now] = [before, next].map(text => frontmatterBlockToYamlText(splitFrontmatter(text.replace(/^\uFEFF/, '')).frontmatter))
  if (!old || !now) return restoreLineEndingsBlock(before, next)
  const values = read(now) as Record<string, unknown>
  const [was, is] = [linesByField(old), linesByField(now)]
  const lines: string[] = []
  for (const [name, { own }] of is) {
    const kept = was.get(name)
    if (name && kept) was.delete(name)
    const written = kept && name ? (read(kept.own.join('\n')) as Record<string, unknown> | undefined)?.[name] : undefined
    // A field that is gone leaves the comment above it, before what is new or at the end.
    if (name === '') for (const [, rest] of was) lines.push(...rest.above)
    else {
      const isUnchanged = kept !== undefined && written !== undefined && isSame(written, values[name])
      const beside = kept && !isUnchanged ? commentBeside(name, kept.own, written) : ''
      lines.push(...kept?.above ?? [], ...(isUnchanged ? kept.own : beside ? [`${own[0]}${beside}`, ...own.slice(1)] : own))
    }
  }
  const text = lines.join('\n').replace(/\n+$/, '')
  return restoreLineEndingsBlock(before, isSame(read(text), values) ? next.replace(now, () => text) : next)
}
