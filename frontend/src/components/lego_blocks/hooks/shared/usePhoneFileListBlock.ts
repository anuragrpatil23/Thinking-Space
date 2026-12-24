import { useCallback, useMemo } from 'react'
import { useIndexReadingBlock } from '@/components/lego_blocks/hooks/shared/useIndexReadingBlock'
import { joinPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import type { NodeState } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { phoneFileGroupsBlock, type PhoneFileGroupBlock, type PhoneFileLineBlock } from '@/services/lego_blocks/units/phoneFileWordsBlock'
import { readPhoneFileLinesOrch, readPhoneFolderFactsOrch, type PhoneFolderFactsBlock } from '@/services/orchestrators/phoneFilesOrch'

export type PhoneFileLinesBlock = ReadonlyMap<string, PhoneFileLineBlock>
const NO_LINES: PhoneFileLinesBlock = new Map()
const UNREADABLE = { asked: null as string | null, lines: NO_LINES }
const NO_FACTS: PhoneFolderFactsBlock = { counts: new Map(), withFolders: new Set() }

/** When these files were changed and how they begin, or null until the index has said it of these. */
export function usePhoneFileLinesBlock(paths: string[]): PhoneFileLinesBlock | null {
  const asked = paths.join('\n')
  const read = useCallback(async () => ({ asked, lines: asked ? await readPhoneFileLinesOrch(asked.split('\n')) as PhoneFileLinesBlock : NO_LINES }), [asked])
  const found = useIndexReadingBlock<typeof UNREADABLE>(read, UNREADABLE)
  // With no index to be read the names are there all the same
  return found && (found.asked === asked || found === UNREADABLE) ? found.lines : null
}

export function usePhoneFolderFactsBlock(): PhoneFolderFactsBlock | null {
  return useIndexReadingBlock(readPhoneFolderFactsOrch, NO_FACTS)
}

/** The files of a folder in their groups, or null while they are being read. */
export function usePhoneFileGroupsBlock(folder: string, node: NodeState): { groups: PhoneFileGroupBlock[] | null; lines: PhoneFileLinesBlock } {
  const paths = useMemo(() => node.files.map(name => joinPath(folder, name)), [folder, node.files])
  const lines = usePhoneFileLinesBlock(paths)
  const groups = useMemo(() => {
    if (!node.loaded || !lines) return null
    const sections = node.map?.sections.map(({ title, entries }) => ({ heading: title, paths: entries.filter(entry => !entry.missing && !entry.duplicate).map(entry => joinPath(folder, entry.file)) }))
    return phoneFileGroupsBlock(paths, lines, sections ?? null)
  }, [folder, lines, node.loaded, node.map, paths])
  return { groups, lines: lines ?? NO_LINES }
}
