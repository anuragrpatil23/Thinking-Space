import { useMemo } from 'react'
import { usePhoneFileLinesBlock } from '@/components/lego_blocks/hooks/shared/usePhoneFileListBlock'
import type { usePhoneRowActionsBlock } from '@/components/lego_blocks/hooks/shared/usePhoneRowActionsBlock'
import { useVaultSearchBlock } from '@/components/lego_blocks/hooks/units/useVaultSearchBlock'
import { PhoneFileRowBlock, PhoneFolderRowBlock } from '@/components/lego_blocks/units/PhoneFileRowBlock'
import { PhoneListGroupBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import SearchResultSummaryBlock from '@/components/lego_blocks/units/SearchResultSummaryBlock'
import { getParentPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import { vaultSearchTokensBlock } from '@/services/lego_blocks/units/vaultSearchRankBlock'
import { setSearchHighlightQueryBlock } from '@/services/lego_blocks/units/searchHighlightTermsBlock'

const HITS = 60

/** What matches in this folder and the folders in it, the best first. A note opened from here has the words lit up. */
export default function PhoneFilesSearchBlock({ folder, query, rowProps, countOf, onOpenFile, onEnter }: {
  folder: string
  query: string
  rowProps: ReturnType<typeof usePhoneRowActionsBlock>['rowProps']
  countOf: (path: string) => number | null
  onOpenFile: (path: string) => void
  onEnter: (path: string) => void
}) {
  const ranking = useVaultSearchBlock(query, { scope: folder, limit: HITS })
  const tokens = useMemo(() => vaultSearchTokensBlock(query), [query])
  const lines = usePhoneFileLinesBlock(useMemo(() => (ranking?.hits ?? []).filter(hit => hit.kind === 'file').map(hit => hit.path), [ranking]))
  const placeOf = (path: string) => getParentPath(path).slice(folder.length + 1).split('/').join(' › ')
  return (
    <>
      <div className="px-4 pb-2"><SearchResultSummaryBlock ranking={ranking} /></div>
      {ranking && ranking.hits.length > 0 && (
        <PhoneListGroupBlock>
          {ranking.hits.map(({ path, kind }) => (kind === 'folder' ? (
            <PhoneFolderRowBlock key={path} {...rowProps(path, 'folder')} depth={0} count={countOf(path)} isOpen={false} where={placeOf(path) || undefined} tokens={tokens} onEnter={() => onEnter(path)} />
          ) : (
            <PhoneFileRowBlock
              key={path} {...rowProps(path, 'file')} line={lines?.get(path) ?? null} where={placeOf(path)} tokens={tokens}
              onOpen={() => { setSearchHighlightQueryBlock(query.trim().toLowerCase()); onOpenFile(path) }}
            />
          )))}
        </PhoneListGroupBlock>
      )}
    </>
  )
}
