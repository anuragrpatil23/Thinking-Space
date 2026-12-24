// Creating a day's todo note and ticking one of its checkboxes (todosOrch).
// Uses VaultFS abstraction — works on web (via backend) or Capacitor (local fs).

import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { rewriteNoteBlock } from '@/services/lego_blocks/units/noteRewriteBlock'
import { createNote, generateKey, parseNote, stringifyNote, NODE_TYPE_LEVEL } from '@/services/lego_blocks/units/yamlNoteBlock'

const CHECKBOX_RE = /^- \[([ xX])\] (.+)$/

// ── Toggle a todo checkbox ──

export async function toggleTodo(
  fs: VaultFS,
  filePath: string,
  lineNumber: number,
) {
  let resultText = ''
  let resultChecked = false

  await fs.process(filePath, (content) => {
    const lines = content.split('\n')

    if (lineNumber < 1 || lineNumber > lines.length) {
      throw new Error(`Line ${lineNumber} out of range (file has ${lines.length} lines)`)
    }

    const line = lines[lineNumber - 1]
    const m = line.trim().match(CHECKBOX_RE)
    if (!m) throw new Error(`Line ${lineNumber} is not a checkbox line`)

    const leading = line.slice(0, line.length - line.trimStart().length)
    const wasChecked = m[1].toLowerCase() === 'x'
    resultText = m[2].trim()
    resultChecked = !wasChecked

    lines[lineNumber - 1] = wasChecked
      ? `${leading}- [ ] ${resultText}`
      : `${leading}- [x] ${resultText}`

    return lines.join('\n')
  })

  return {
    text: resultText,
    checked: resultChecked,
    line: lineNumber,
    file: filePath,
  }
}

// ── Create todos ──

export async function createTodo(
  fs: VaultFS,
  folderPath: string,
  dateStr: string,
  items: string[],
) {
  await fs.mkdir(folderPath)

  const filename = `${dateStr}.md`
  const filePath = `${folderPath}/${filename}`

  const newLines = items
    .filter(item => item.trim())
    .map(item => `- [ ] ${item.trim()}`)

  if (newLines.length === 0) throw new Error('No valid items provided')

  let content: string
  const now = new Date().toISOString()
  const defaultTitle = `Todos ${dateStr}`
  const todoKeyBase = generateKey(`${folderPath}-${dateStr}-todos`) || generateKey(`${dateStr}-todos`) || 'todos'
  const existing = await readIfThereBlock(fs, filePath)
  const fileExists = existing !== null
  if (existing !== null) {
    const parsed = parseNote(existing)

    if (parsed) {
      const note = parsed
      const fallback = createNote({
        type: 'thought',
        title: defaultTitle,
        tags: ['todo'],
        body: '',
      })

      note.frontmatter.uuid = nonEmpty(note.frontmatter.uuid) || fallback.frontmatter.uuid
      note.frontmatter.type = 'thought'
      note.frontmatter.level = NODE_TYPE_LEVEL.thought
      note.frontmatter.title = nonEmpty(note.frontmatter.title)
        ? note.frontmatter.title
        : defaultTitle
      note.frontmatter.key = nonEmpty(note.frontmatter.key)
        ? note.frontmatter.key
        : todoKeyBase
      note.frontmatter.status = note.frontmatter.status || 'active'
      note.frontmatter.created_at = nonEmpty(note.frontmatter.created_at)
        ? note.frontmatter.created_at
        : fallback.frontmatter.created_at
      note.frontmatter.updated_at = now
      note.frontmatter.tags = [...new Set([...(note.frontmatter.tags ?? []), 'todo'])]
      note.frontmatter.todo_date = dateStr

      let body = note.body
      if (body && !body.endsWith('\n')) body += '\n'
      note.body = body + newLines.join('\n') + '\n'
      content = rewriteNoteBlock(existing, note)
    } else {
      let legacyBody = existing
      if (legacyBody && !legacyBody.endsWith('\n')) legacyBody += '\n'

      const note = createNote({
        type: 'thought',
        title: defaultTitle,
        tags: ['todo'],
        body: legacyBody + newLines.join('\n') + '\n',
      })
      note.frontmatter.key = todoKeyBase
      note.frontmatter.todo_date = dateStr
      content = stringifyNote(note)
    }
  } else {
    const note = createNote({
      type: 'thought',
      title: defaultTitle,
      tags: ['todo'],
      body: newLines.join('\n') + '\n',
    })
    note.frontmatter.key = todoKeyBase
    note.frontmatter.todo_date = dateStr
    content = stringifyNote(note)
  }

  await fs.write(filePath, content, { expected: existing })

  return {
    output_path: filePath,
    items_added: newLines.length,
    appended: fileExists,
  }
}

function nonEmpty(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value : ''
}
