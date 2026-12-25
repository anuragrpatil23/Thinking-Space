// Obsidian's canvases (`.canvas`, JSON): the notes and pictures on one, after a file or folder has moved. Only the
// words that change are written anew, so the file stays as Obsidian wrote it.
import { isSameOrChildPathBlock, remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

const FILE_OR_TEXT = /("(file|text)"\s*:\s*)("(?:[^"\\]|\\.)*")/g

/** `rewriteText` answers a card's own text after the move: it is markdown, with links of its own. */
export function moveOnCanvasBlock(content: string, from: string, to: string, rewriteText: (text: string) => string): string {
  return content.replace(FILE_OR_TEXT, (full: string, before: string, key: string, quoted: string) => {
    let value: string
    try { value = JSON.parse(quoted) as string } catch { return full }
    const next = key === 'text' ? rewriteText(value) : isSameOrChildPathBlock(value, from) ? remapPathAfterMoveBlock(value, from, to) : value
    return next === value ? full : `${before}${JSON.stringify(next)}`
  })
}
