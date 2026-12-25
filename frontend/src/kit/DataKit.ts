// DataKit: what a tab keeps, finds and works out.
//
//   import { useTabRecordsBlock, tabField } from '@/kit/DataKit'
//
// Each piece is described in docs/personal-tabs/kit/datakit.md, in the order it stands here. The kits, and
// how a piece is added: ./index.ts. Only `export … from` lines here: the build counts on it (vite.config.ts).

// ── Records, logs, journals and settings ──
export { tabField, type TabRecordBlock, type TabValuesBlock, type TabFieldsBlock } from '@/services/lego_blocks/units/tabRecordCodecBlock'
export {
  defineTabCollectionOrch,
  defineTabThingsOrch,
  tabThingCollectionOrch,
  tabThingLogOrch,
  tabThingJournalOrch,
  defineTabLogOrch,
  defineTabJournalOrch,
  loadTabRecordsOrch,
  loadTabThingsOrch,
  addTabRecordOrch,
  updateTabRecordOrch,
  updateTabLogRowOrch,
  loadTabLogOrch,
  loadTabLogRowsOrch,
  appendTabLogRowOrch,
  appendTabLogRowsOrch,
  loadTabSettingsOrch,
  type TabCollectionBlock,
  type TabLogBlock,
  type TabJournalBlock,
  type TabJournalEntryBlock,
  type TabLogRowBlock,
  type TabRecordPatchBlock,
  type TabUnreadableFileBlock,
} from '@/services/orchestrators/tabDataOrch'
export { useTabRecordsBlock, type UseTabRecordsBlock } from '@/components/lego_blocks/hooks/useTabRecordsBlock'
export { useTabThingsBlock, type UseTabThingsBlock } from '@/components/lego_blocks/hooks/useTabThingsBlock'
export { useTabLogBlock, type UseTabLogBlock } from '@/components/lego_blocks/hooks/useTabLogBlock'
export { useTabJournalBlock, type UseTabJournalBlock } from '@/components/lego_blocks/hooks/useTabJournalBlock'
export { useTabSettingsBlock } from '@/components/lego_blocks/hooks/useTabSettingsBlock'
export { changedValuesBlock } from '@/services/lego_blocks/units/changedValuesBlock'
export { useTabDraftBlock } from '@/components/lego_blocks/hooks/useTabDraftBlock'

// ── Anything else a page loads ──
export { useTabLoadBlock, type TabLoadBlock, type TabLoadOptionsBlock } from '@/components/lego_blocks/hooks/useTabLoadBlock'

// ── Files of any kind ──
export type { TabDataFolderBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
export { FileDropBlock } from '@/components/lego_blocks/units/ui/FileDropBlock'
export { TabPhotoDialogBlock } from '@/components/lego_blocks/units/ui/TabPhotoDialogBlock'
export { saveTabFilesOrch, listTabFilesOrch, listTabFoldersOrch, hashTabFileOrch, moveTabFileOrch, type TabFileBlock, type TabSavedFileBlock } from '@/services/orchestrators/tabFilesOrch'
export { openTabFileOrch } from '@/services/orchestrators/tabFileOpenOrch'
export { trashTabFilesOrch, type TabTrashResultBlock } from '@/services/orchestrators/tabFileTrashOrch'

// ── Any text file in the vault ──
export { readTabVaultTextOrch, readTabVaultNoteOrch, listTabVaultFilesOrch, writeTabVaultTextOrch, changeTabVaultTextOrch, TabVaultFileChangedBlock, type TabVaultNoteBlock, type TabVaultListOptionsBlock } from '@/services/orchestrators/tabVaultFilesOrch'

// ── Kept for a while ──
export { useTabChoiceBlock } from '@/components/lego_blocks/hooks/useTabChoiceBlock'
export { useKeptTextBlock } from '@/components/lego_blocks/hooks/shared/useKeptTextBlock'
export { useSessionStateBlock } from '@/components/lego_blocks/hooks/shared/useSessionStateBlock'
export { defineTabReadCacheBlock, type TabReadCacheBlock, type TabReadCacheOptionsBlock } from '@/services/lego_blocks/integrations/tabReadCacheBlock'
export { useTabCachedBlock, type TabCachedBlock, type TabCachedOptionsBlock, type TabCachedStatusBlock } from '@/components/lego_blocks/hooks/useTabCachedBlock'

// ── Questions over tables (SQL) ──
export { useTabSqlBlock, type UseTabSqlBlock } from '@/components/lego_blocks/hooks/useTabSqlBlock'
export { SqlQueryFieldBlock, type SqlQueryFieldBlockProps } from '@/components/lego_blocks/units/ui/SqlQueryFieldBlock'
export {
  TabSqlProblemBlock,
  type TabSqlTableBlock,
  type TabSqlColumnBlock,
  type TabSqlColumnTypeBlock,
  type TabSqlViewBlock,
  type TabSqlResultBlock,
  type TabSqlValueBlock,
  type TabSqlKindBlock,
} from '@/services/lego_blocks/units/tabSqlRulesBlock'

// ── Finding notes and files ──
export { searchTabVaultOrch, findTabVaultFileOrch, type TabVaultHitBlock } from '@/services/orchestrators/tabServicesOrch'
