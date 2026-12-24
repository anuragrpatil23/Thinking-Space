import yaml from 'js-yaml'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { writeNotebookSidecarBlock } from '@/services/lego_blocks/integrations/notebookSidecarBlock'

/**
 * Update or insert `sort_order` in a markdown file's YAML frontmatter; nothing else in the
 * text changes. A note that opens with a line of dashes and has no frontmatter is left as it
 * is: its place is in the folder's own file.
 */
export function updateSortOrderInContentBlock(content: string, sortOrder: number): string {
  const line = `sort_order: ${sortOrder}`
  const open = /^\s*---[ \t]*(\r?\n)/.exec(content)
  if (!open) return `---\n${line}\n---\n${content}`

  const start = open[0].length
  const close = /^---[ \t]*$/m.exec(content.slice(start).replace(/\r/g, ' '))
  if (!close) return content
  const fields = content.slice(start, start + close.index)
  if (!isFieldsBlock(fields)) return content

  const changed = /^sort_order\s*:/m.test(fields)
    ? fields.replace(/^sort_order\s*:.*$/m, line)
    : `${fields}${line}${open[1]}`
  return `${open[0]}${changed}${content.slice(start + close.index)}`
}

/** Whether the text between two lines of dashes is properties, and not a piece of the note. */
function isFieldsBlock(text: string): boolean {
  if (!text.trim()) return true
  try {
    const parsed = yaml.load(text)
    return parsed === undefined || parsed === null || (typeof parsed === 'object' && !Array.isArray(parsed))
  } catch {
    return false
  }
}

async function writeSortOrderToFile(path: string, sortOrder: number): Promise<void> {
  const fs = getVaultFS()
  const content = await fs.read(path)
  const updated = updateSortOrderInContentBlock(content, sortOrder)
  if (updated !== content) await fs.write(path, updated, { expected: content })
}

/**
 * Saves the order a person gave a folder's files: all of it in the folder's own file, which is
 * what is read back, then each note's place in the note.
 */
export async function writeNotebookOrderBlock(folderPath: string, orderedPaths: string[]): Promise<void> {
  const order = await writeNotebookSidecarBlock(folderPath, orderedPaths)
  const prefix = folderPath ? `${folderPath}/` : ''
  await Promise.all(orderedPaths
    .filter(path => /\.md$/i.test(path))
    .map(path => writeSortOrderToFile(path, order.indexOf(path.slice(prefix.length)) + 1)))
}
