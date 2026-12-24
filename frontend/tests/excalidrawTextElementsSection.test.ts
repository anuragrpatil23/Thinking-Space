import { describe, expect, it } from 'vitest'
import { parseExcalidrawScene, serializeExcalidrawScene } from '@/services/lego_blocks/integrations/excalidrawFileBlock'

const rectangle = {
  id: 'r1', type: 'rectangle', x: 0, y: 0, width: 10, height: 10, version: 1, versionNonce: 1, isDeleted: false,
}
const scene = { elements: [rectangle], appState: {}, files: {} }

const drawing = (textSection: string, tail: string) =>
  `---\n\nexcalidraw-plugin: parsed\n\n---\n# Excalidraw Data\n\n## Text Elements\n${textSection}%%\n## Drawing\n\`\`\`json\n${JSON.stringify({ elements: [rectangle] })}\n\`\`\`\n%%${tail}`

describe('saving a drawing with a Text Elements section', () => {
  // With nothing between the heading and `%%`, the search for the section's
  // end used to run on to the `%%` that closes the file and replace the whole
  // drawing with an empty text section.
  it.each([['a newline', '\n'], ['no newline', '']])('keeps the drawing when the section is empty and the file ends in %s', (_label, tail) => {
    const saved = serializeExcalidrawScene(drawing('', tail), scene)
    expect(parseExcalidrawScene(saved)?.elements).toHaveLength(1)
    expect(saved).toContain('\n%%\n## Drawing\n```json\n')
    // and it stays that way: the next save starts from this one.
    expect(serializeExcalidrawScene(saved, scene)).toBe(saved)
  })

  it('writes a file with a filled section exactly as before', () => {
    const saved = serializeExcalidrawScene(drawing('Old label ^abc123\n\n', '\n'), scene)
    const json = saved.split('```json\n')[1].split('\n```')[0]
    expect(saved).toBe(
      `---\n\nexcalidraw-plugin: parsed\n\n---\n# Excalidraw Data\n\n## Text Elements\n\n\n%%\n## Drawing\n\`\`\`json\n${json}\n\`\`\`\n%%\n`,
    )
  })
})

it("keeps Obsidian's lists of the pictures and links under the texts", () => {
  const lists = '## Element Links\nr1: [[A note]]\n\n## Embedded Files\n1234abcd: [[cat.png]]\n\n'
  const saved = serializeExcalidrawScene(drawing(`Old label ^abc123\n\n${lists}`, '\n'), scene)
  expect(saved).toContain(`\n${lists}%%\n## Drawing`)
  expect(saved).not.toContain('Old label')
  expect(serializeExcalidrawScene(saved, scene)).toBe(saved)
})

it('opens a drawing with Windows line ends, and saves it with them', () => {
  const file = drawing('Old label ^abc123\n\n', '\n')
  const windows = file.replace(/\n/g, '\r\n')
  expect(parseExcalidrawScene(windows)?.elements).toHaveLength(1)
  expect(serializeExcalidrawScene(windows, scene)).toBe(serializeExcalidrawScene(file, scene).replace(/\n/g, '\r\n'))
})
