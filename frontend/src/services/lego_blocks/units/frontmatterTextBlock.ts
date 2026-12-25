// The frontmatter of a note as text: cut off, read, written back, and listed for the header.
import yaml from 'js-yaml'

/** A number only when it is written as that number: `0123` (a phone) and `1.10` (a version) stay the text they are. */
const plainNumber = (tag: string) => new yaml.Type(tag, {
  kind: 'scalar',
  resolve: (data: unknown) => typeof data === 'string' && data !== '' && String(Number(data)) === data && Number.isFinite(Number(data)),
  construct: Number,
})
/** YAML in which what would be written back in another way is text: such numbers, and days. */
export const YAML_AS_WRITTEN_BLOCK = yaml.CORE_SCHEMA.extend({ implicit: [plainNumber('tag:yaml.org,2002:int'), plainNumber('tag:yaml.org,2002:float')] })

export interface MarkdownFrontmatterMetaEntry {
  key: string
  value: string
}

export interface MarkdownFrontmatterMetaState {
  hasFrontmatter: boolean
  yamlText: string
  entries: MarkdownFrontmatterMetaEntry[]
  parseError: string | null
}

export function stripFrontmatter(content: string): string {
  return splitFrontmatter(content).body
}

export function splitFrontmatter(content: string): { frontmatter: string; body: string } {
  const normalized = content.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  if (lines[0] !== '---') return { frontmatter: '', body: normalized }

  let closingIndex = -1
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i] === '---') {
      closingIndex = i
      break
    }
  }
  if (closingIndex < 0) return { frontmatter: '', body: normalized }

  const frontmatter = `${lines.slice(0, closingIndex + 1).join('\n')}\n`
  const body = lines.slice(closingIndex + 1).join('\n')
  return { frontmatter, body }
}

/** The part of a note its properties can depend on: what to key a YAML parse
 *  on, so typing in the body does not repeat it. Normally the frontmatter. A
 *  note that opens with `---` but that `splitFrontmatter` reads as having none
 *  (blank lines first, trailing spaces on a fence) comes back whole, because
 *  `parseNote` is more lenient and does find properties in it. */
export function frontmatterSourceBlock(content: string): string {
  const { frontmatter } = splitFrontmatter(content)
  if (frontmatter) return frontmatter
  return content.trimStart().startsWith('---') ? content : ''
}

/** Whether the text between two lines of dashes is properties, and not a piece of the note under a line. */
export function isPropertiesTextBlock(text: string): boolean {
  if (!text.trim()) return true
  try {
    const parsed = yaml.load(text)
    return parsed === undefined || parsed === null || (typeof parsed === 'object' && !Array.isArray(parsed))
  } catch {
    return false
  }
}

export function frontmatterBlockToYamlText(frontmatterBlock: string): string {
  if (!frontmatterBlock) return ''
  const normalized = frontmatterBlock.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  if (lines[0]?.trim() === '---') lines.shift()
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  if (lines[lines.length - 1]?.trim() === '---') lines.pop()
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  return lines.join('\n')
}

export function yamlTextToFrontmatterBlock(yamlText: string): string {
  const normalized = yamlText.replace(/\r\n/g, '\n').replace(/^\n+/, '').trimEnd()
  if (normalized.trim() === '') return ''
  return `---\n${normalized}\n---\n`
}

export function parseFrontmatterObject(frontmatterBlock: string): Record<string, unknown> {
  const yamlText = frontmatterBlockToYamlText(frontmatterBlock)
  if (!yamlText.trim()) return {}
  try {
    const parsed = yaml.load(yamlText)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ...(parsed as Record<string, unknown>) }
    }
  } catch {
    return {}
  }
  return {}
}

export function frontmatterObjectToBlock(frontmatter: Record<string, unknown>): string {
  const sanitized: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(frontmatter)) {
    if (value === undefined) continue
    sanitized[key] = value
  }
  const dumped = yaml.dump(sanitized, { lineWidth: 120, noRefs: true }).trimEnd()
  return yamlTextToFrontmatterBlock(dumped)
}

function toFrontmatterEntryValue(value: unknown): string {
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function buildFrontmatterMetaState(content: string): MarkdownFrontmatterMetaState {
  const { frontmatter } = splitFrontmatter(content)
  if (!frontmatter) {
    return {
      hasFrontmatter: false,
      yamlText: '',
      entries: [],
      parseError: null,
    }
  }

  const yamlText = frontmatterBlockToYamlText(frontmatter)
  if (yamlText.trim() === '') {
    return {
      hasFrontmatter: true,
      yamlText,
      entries: [],
      parseError: null,
    }
  }

  try {
    const parsed = yaml.load(yamlText, { schema: YAML_AS_WRITTEN_BLOCK })
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed as Record<string, unknown>).map(([key, value]) => ({
        key,
        value: toFrontmatterEntryValue(value),
      }))
      return {
        hasFrontmatter: true,
        yamlText,
        entries,
        parseError: null,
      }
    }

    return {
      hasFrontmatter: true,
      yamlText,
      entries: [
        {
          key: '(value)',
          value: toFrontmatterEntryValue(parsed),
        },
      ],
      parseError: null,
    }
  } catch (error) {
    return {
      hasFrontmatter: true,
      yamlText,
      entries: [],
      parseError: error instanceof Error ? error.message : 'Invalid YAML frontmatter',
    }
  }
}
