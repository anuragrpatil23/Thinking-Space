import { getNodesByPaths, getVaultIndexRecordsByPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { stripFrontmatter } from '@/services/lego_blocks/units/frontmatterTextBlock'
import { searchLineBlock, type SearchLineBlock } from '@/services/lego_blocks/units/searchLineBlock'

/** A longer file is not read for one line of it. */
const MAX_BYTES = 200_000
/** One that has to come from iCloud first does not hold up the others. */
const LONGEST_WAIT_MS = 1500

/**
 * For notes found by the words inside them: the line with those words. `fromIndexOnly`: no file is
 * opened, so none has to come from iCloud, and only what the index keeps of a note's beginning can show.
 */
export async function readSearchLinesOrch(paths: string[], query: string, fromIndexOnly = false): Promise<Map<string, SearchLineBlock>> {
  const [records, rows] = await Promise.all([getVaultIndexRecordsByPaths(paths), getNodesByPaths(paths)])
  const sizes = new Map(records.map(({ path, size }) => [path, size]))
  const found = await Promise.all(paths.map(async (path) => {
    const fromIndex = searchLineBlock(rows.get(path)?.bodyExcerpt ?? '', query)
    if (fromIndexOnly || (sizes.get(path) ?? Infinity) > MAX_BYTES) return [path, fromIndex] as const
    const text = await Promise.race([
      getVaultFS().read(path).catch(() => ''),
      new Promise<string>((resolve) => { setTimeout(() => resolve(''), LONGEST_WAIT_MS) }),
    ])
    return [path, searchLineBlock(stripFrontmatter(text), query) ?? fromIndex] as const
  }))
  return new Map(found.filter((one): one is readonly [string, SearchLineBlock] => one[1] !== null))
}
