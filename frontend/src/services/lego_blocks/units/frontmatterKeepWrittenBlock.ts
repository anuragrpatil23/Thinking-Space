// The fields of a note, written again with what the person wrote around them: a comment, a list on one line, a quote.
// YAML is read into values, and a comment is no value: written back from the values alone it was gone (2026-12-25).
import yaml from 'js-yaml'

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

/**
 * `next`, a note as it is about to be written, with every field that still says the same as in `before` in the words
 * it had there, and the comments where they stood. Should the two not say the same in the end, `next` as it is.
 */
export function keepWrittenFrontmatterBlock(before: string, next: string): string {
  const [old, now] = [before, next].map(text => frontmatterBlockToYamlText(splitFrontmatter(text.replace(/^\uFEFF/, '')).frontmatter))
  if (!old || !now) return next
  const values = read(now) as Record<string, unknown>
  const [was, is] = [linesByField(old), linesByField(now)]
  const lines: string[] = []
  for (const [name, { own }] of is) {
    const kept = was.get(name)
    if (name && kept) was.delete(name)
    const written = kept && name ? (read(kept.own.join('\n')) as Record<string, unknown> | undefined)?.[name] : undefined
    // A field that is gone leaves the comment above it, before what is new or at the end.
    if (name === '') for (const [, rest] of was) lines.push(...rest.above)
    else lines.push(...kept?.above ?? [], ...(kept && written !== undefined && isSame(written, values[name]) ? kept.own : own))
  }
  const text = lines.join('\n').replace(/\n+$/, '')
  return isSame(read(text), values) ? next.replace(now, () => text) : next
}
