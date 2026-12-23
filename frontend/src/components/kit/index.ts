// THE KIT: everything a personal tab is built from, behind one import.
//
//   import { TabPageBlock, DataTableBlock, useTabRecordsBlock, tabField } from '@/components/kit'
//
// A tab imports from here, from `react`, from `lucide-react` (icons) and from
// its own folder. Nothing else. `npm run tabs:check` enforces that.
// docs/personal-tabs/KIT.md is the map: what to use for what. The pages in docs/personal-tabs/kit/
// describe each piece, in the order it stands here. The kits (UIKit, DataKit, …) are how the pages are
// sorted, never a name to import; UIKit here is ours, not Apple's.
//
// Adding to the kit: write the piece where the architecture contract puts it
// (docs/contracts/CODE-ARCHITECTURE.md), export it here under its real name,
// and give it a row on its kit's page. A test fails until all three agree.
//
// This is the one barrel file in the app. It exists because "one place to look"
// is what stops an agent rebuilding what is already here.

// ═════ UIKit: the tab, its pages and typing (docs/personal-tabs/kit/uikit-pages.md) ═════

// ── The tab itself ──
export { definePersonalTabBlock, personalTabRouteBlock, type PersonalTabManifestBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
export type { TabFindBlock, TabFindItemBlock } from '@/services/lego_blocks/units/tabFindBlock'
export type { ExampleTabBlock, ExampleFilesBlock, ExampleFileBlock } from '@/services/lego_blocks/units/exampleTabBlock'
export { TabWorkspaceBlock } from '@/components/lego_blocks/integrations/TabWorkspaceBlock'
export type { WorkspaceNavSectionBlock, WorkspaceNavGroupBlock, WorkspaceNavItemBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
export { useTabPlaceBlock, useOpenTabBlock } from '@/components/lego_blocks/hooks/useTabPlaceBlock'
export { usePersonalTabNameBlock } from '@/components/lego_blocks/hooks/usePersonalTabNameBlock'
export { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
export { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
export { useRouteActivityBlock, useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
export { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'

// ── Pages and panels ──
export { TabPageBlock, TabSectionBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
export { WorkspacePanelBlock, panelClassBlock, WorkspaceSectionLabelBlock, WorkspaceSegmentedBlock, WorkspaceFactRowBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
export { HeadingBlock, type HeadingLevelBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
export { ViewTabsBlock, type ViewTabBlock } from '@/components/lego_blocks/units/ui/ViewTabsBlock'
export { SidePanelBlock } from '@/components/lego_blocks/units/ui/SidePanelBlock'
export { WorkspaceWidePanelBlock } from '@/components/lego_blocks/units/ui/WorkspaceWidePanelBlock'
export { default as RecordPanelBlock, RecordPanelLeadBlock, RecordPanelSectionBlock, RecordPanelTextBlock, type RecordPanelOutlineRowBlock } from '@/components/lego_blocks/units/ui/RecordPanelBlock'
export { PagePanelBlock } from '@/components/lego_blocks/units/ui/PagePanelBlock'
export { ResizablePaneBlock } from '@/components/lego_blocks/units/ui/ResizablePaneBlock'
export { default as WorkspacePaneFillBlock } from '@/components/lego_blocks/units/ui/WorkspacePaneFillBlock'
export { PathBlock, type PathStepBlock } from '@/components/lego_blocks/units/ui/PathBlock'

// ── Buttons and typing ──
export { Button } from '@/components/lego_blocks/units/ui/button'
export { IconButtonBlock, ActionBarBlock, type TabActionBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
export { TextLinkBlock } from '@/components/lego_blocks/units/ui/TextLinkBlock'
export { TileBlock } from '@/components/lego_blocks/units/ui/TileBlock'
export {
  FormBlock,
  FormActionsBlock,
  FieldRowBlock,
  TextFieldBlock,
  TextAreaFieldBlock,
  NumberFieldBlock,
  DateFieldBlock,
  SelectFieldBlock,
  SwitchFieldBlock,
  CheckboxBlock,
  SearchFieldBlock,
  TagsFieldBlock,
  FieldBlock,
  type SelectOptionBlock,
} from '@/components/lego_blocks/units/ui/FieldsBlock'
export { default as ColorPickerBlock, type ColorPickerBlockProps } from '@/components/lego_blocks/units/ColorPickerBlock'
export { TextInPlaceBlock } from '@/components/lego_blocks/units/ui/TextInPlaceBlock'
export { ComposerBlock, FieldActionBlock, ComposerPillBlock, ComposerActionBlock, type ComposerBlockProps, type ComposerBlockHandle } from '@/components/lego_blocks/units/ui/ComposerBlock'
export {
  InputBlock,
  TextAreaBlock,
  NativeSelectBlock,
  PasswordInputBlock,
  fieldClassBlock,
  FIELD_FRAME_CLASS_BLOCK,
  type ControlSizeBlock,
  type InputBlockProps,
  type TextAreaBlockProps,
  type NativeSelectBlockProps,
  type PasswordInputBlockProps,
} from '@/components/lego_blocks/units/ui/ControlsBlock'

// ── Asking and floating ──
export { DialogBlock, ConfirmDialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
export { PickDialogBlock, type PickOptionBlock } from '@/components/lego_blocks/units/ui/PickDialogBlock'
export { LoadedPictureBlock, OpeningPageBlock, OpeningPictureBlock } from '@/components/lego_blocks/units/ui/LoadedPictureBlock'
export { useConfirmDialogBlock, type ConfirmQuestionBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
export { PopoverBlock, type PopoverBlockProps } from '@/components/lego_blocks/units/ui/PopoverBlock'
export { HoverCardBlock } from '@/components/lego_blocks/units/ui/HoverCardBlock'
export { default as OverflowMenuButtonBlock } from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
export { default as ContextMenuBlock, type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
export { PreviewMenuBlock } from '@/components/lego_blocks/units/ui/PreviewMenuBlock'
export { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'

// ── Labels, colours and icons ──
export { default as ChipBadgeBlock, type ChipColorBlock, type LabelToneBlock } from '@/components/lego_blocks/units/ChipBadgeBlock'
export { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
export { ProjectColorAreaBlock, ProjectColorNameBlock, ProjectColorMarkBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
export { TONE_CLASS_BLOCK, type ToneBlock } from '@/components/lego_blocks/units/ui/toneClassBlock'
export { cn } from '@/lib/utils'
export * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
export type { AppIconBlock } from '@/components/lego_blocks/units/ui/appIconsBlock'
export type { AppIconMeaningBlock } from '@/components/lego_blocks/units/ui/appIconNotesBlock'

// ── Nothing to show, still loading, something broke, done ──
export {
  DataStateBlock,
  EmptyStateBlock,
  LoadingStateBlock,
  ErrorStateBlock,
  StateLineBlock,
  UnreadableFilesBlock,
  BannerBlock,
  ProgressBarBlock,
  type BannerToneBlock,
} from '@/components/lego_blocks/units/ui/StateBlock'
export { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
export { showTabNoticeBlock, showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
export { openTabUndoBlock, type TabUndoBlock } from '@/services/lego_blocks/units/tabUndoBlock'
export { useTabTaskBlock, type TabTaskOptionsBlock, type UseTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
export { copyTabTextOrch } from '@/services/orchestrators/tabServicesOrch'
export type { TabLoadStatusBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
export { default as MoonStillBlock } from '@/components/lego_blocks/units/MoonStillBlock'

// ── Numbers and days in words ──
export {
  formatTabDayBlock,
  formatTabMonthBlock,
  formatTabDayTimeBlock,
  formatTabFullTimeBlock,
  formatTabTimeBlock,
  formatTabHourBlock,
  formatTabDayFromNowBlock,
  formatTabTimeAgoBlock,
  formatTabDurationBlock,
  formatTabNumberBlock,
  formatTabMoneyBlock,
  formatTabPercentBlock,
  formatTabCountBlock,
  toTabDayBlock,
  parseTabDayBlock,
} from '@/services/lego_blocks/units/tabFormatBlock'
export { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'

// ═════ UIKit: tables, lists, days and charts (docs/personal-tabs/kit/uikit-tables.md) ═════

// ── Tables ──
export {
  DataTableBlock,
  TableNameCellBlock,
  TableCellBlock,
  TableTreeCellBlock,
  type DataTableColumnBlock,
  type DataTableEditBlock,
  type DataTableGroupBlock,
  type DataTableRowPlaceBlock,
  type DataTableRowToneBlock,
} from '@/components/lego_blocks/units/ui/DataTableBlock'
export { TableBarBlock, type TableBarPartBlock } from '@/components/lego_blocks/units/ui/TableBarBlock'
export { NumberGridBlock, type NumberGridColumnBlock, type NumberGridRowBlock, type NumberGridCellBlock, type NumberGridOverBlock } from '@/components/lego_blocks/units/ui/NumberGridBlock'

// ── Lists ──
export { ListGroupBlock, ListRowBlock } from '@/components/lego_blocks/units/ui/ListBlock'
export { CardGridBlock, InfoCardBlock, InitialMarkBlock } from '@/components/lego_blocks/units/ui/CardGridBlock'
export { ListAndReadingBlock, ReadingListGroupBlock, ReadingListRowBlock } from '@/components/lego_blocks/units/ui/ListAndReadingBlock'
export { SwipeRowBlock, type SwipeActionBlock } from '@/components/lego_blocks/units/ui/SwipeRowBlock'
export { usePullToRefreshBlock } from '@/components/lego_blocks/hooks/shared/usePullToRefreshBlock'

// ── Days ──
export { CalendarMonthBlock, monthOfTabDayBlock } from '@/components/lego_blocks/units/ui/CalendarMonthBlock'
export { TimelineBlock, type TimelineItemBlock } from '@/components/lego_blocks/units/ui/TimelineBlock'
export { default as MonthStripBlock, type MonthStripItemBlock } from '@/components/lego_blocks/units/ui/MonthStripBlock'

// ── Numbers and charts ──
export { SummaryPanelBlock, StatBlock, StatRowBlock, StatStripBlock, StatCellBlock, type SummaryRowBlock, type StatTrendBlock } from '@/components/lego_blocks/units/ui/StatBlock'
export {
  ChartBlock,
  ChartLegendBlock,
  DonutChartBlock,
  SparklineBlock,
  type ChartSeriesBlock,
  type ChartMarkBlock,
  type ChartColorBlock,
  type ChartLegendItemBlock,
  type DonutSliceBlock,
} from '@/components/lego_blocks/units/ui/ChartBlock'

// ═════ UIKit: boards (docs/personal-tabs/kit/uikit-boards.md) ═════

// ── Columns of cards ──
export { BoardBlock, type BoardColumnBlock } from '@/components/lego_blocks/units/ui/BoardBlock'

// ── A canvas, and what is selected on it ──
export { default as BoardPageBlock } from '@/components/lego_blocks/units/ui/BoardPageBlock'
export { BoardSheetBlock, useBoardDotsBlock } from '@/components/lego_blocks/units/ui/BoardSheetBlock'
export { centreOnBoardBlock } from '@/components/lego_blocks/units/ui/boardCentreBlock'
export { LinkedBoardBlock, type LinkedBoardBoxBlock, type BoardFillBlock } from '@/components/lego_blocks/units/ui/LinkedBoardBlock'
export { layoutLinkedBoardBlock, type LinkedBoardNodeBlock, type LinkedBoardLayoutBlock } from '@/services/lego_blocks/units/linkedBoardLayoutBlock'
export { BOARD_FILL_BLOCK, BOARD_HAND_FONT_STYLE_BLOCK, BOARD_HAND_ORANGE_BLOCK, BOARD_SERIF_STYLE_BLOCK, boardPastelBlock } from '@/components/lego_blocks/units/ui/boardPaletteBlock'
export { InspectorPanelBlock, InspectorSectionBlock, InspectorLinksBlock, type InspectorLinkBlock } from '@/components/lego_blocks/units/ui/InspectorPanelBlock'

// ═════ DataKit (docs/personal-tabs/kit/datakit.md) ═════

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
export { useTabDraftBlock } from '@/components/lego_blocks/hooks/useTabDraftBlock'

// ── Anything else a page loads ──
export { useTabLoadBlock, type TabLoadBlock, type TabLoadOptionsBlock } from '@/components/lego_blocks/hooks/useTabLoadBlock'

// ── Files of any kind ──
export type { TabDataFolderBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
export { FileDropBlock } from '@/components/lego_blocks/units/ui/FileDropBlock'
export { saveTabFilesOrch, listTabFilesOrch, hashTabFileOrch, moveTabFileOrch, type TabFileBlock, type TabSavedFileBlock } from '@/services/orchestrators/tabFilesOrch'
export { trashTabFilesOrch, type TabTrashResultBlock } from '@/services/orchestrators/tabFileTrashOrch'

// ── Any text file in the vault ──
export { readTabVaultTextOrch, readTabVaultNoteOrch, listTabVaultFilesOrch, writeTabVaultTextOrch, TabVaultFileChangedBlock, type TabVaultNoteBlock, type TabVaultListOptionsBlock } from '@/services/orchestrators/tabVaultFilesOrch'

// ── Kept for a while ──
export { useTabChoiceBlock } from '@/components/lego_blocks/hooks/useTabChoiceBlock'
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

// ═════ DocumentKit (docs/personal-tabs/kit/documentkit.md) ═════

// ── Notes and their text ──
export { default as MarkdownTextBlock } from '@/components/lego_blocks/units/ui/MarkdownTextBlock'
export { default as LightMarkdownTextBlock } from '@/components/lego_blocks/units/LightMarkdownTextBlock'
export { markdownTableComponentsBlock, MarkdownTableBlock } from '@/components/lego_blocks/units/ui/markdownTableBlock'
export { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle, type InlineEditorBlockProps } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
export { useReadVaultFileBlock } from '@/components/lego_blocks/hooks/useReadVaultFileBlock'
export { useOpenVaultFileBlock } from '@/components/lego_blocks/hooks/useOpenVaultFileBlock'

// ── Marking words, writing by hand ──
export { MarkableTextBlock, type TextMarkBlock, type TextMarkChoiceBlock } from '@/components/lego_blocks/units/ui/MarkableTextBlock'
export { findTextPassageBlock, type TextRangeBlock } from '@/services/lego_blocks/units/textMarksBlock'
export { nearestTextBlock, type NearestTextChoiceBlock } from '@/services/lego_blocks/units/nearestTextBlock'
export { InkSheetBlock } from '@/components/lego_blocks/integrations/InkSheetBlock'
export { joinInkFencedBlock, splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'
export type { InkSheetStrokeBlock } from '@/services/lego_blocks/units/inkSheetBlock'

// ── Reading PDFs, spreadsheets and zips ──
export {
  readTabPdfTextOrch,
  readTabSheetOrch,
  readTabZipOrch,
  importTabDocumentPasswordsOrch,
  canReadTabDocumentsOrch,
  type TabDocumentSourceBlock,
  type TabDocumentOptionsBlock,
  type TabDocumentOpenedWithBlock,
} from '@/services/orchestrators/tabDocumentsOrch'
export { TabPdfViewBlock } from '@/components/lego_blocks/integrations/TabPdfViewBlock'
export { DocumentError, DocumentProblemBlock, type DocumentProblemKindBlock } from '@/services/lego_blocks/units/documentProblemBlock'
export { useTabDocumentPasswordsBlock, type UseTabDocumentPasswordsBlock } from '@/components/lego_blocks/hooks/useTabDocumentPasswordsBlock'
export type { PdfTextPagesBlock, PdfTextItemBlock } from '@/services/lego_blocks/units/pdfTextPositionsBlock'
export type { SheetRowsBlock, SheetCellBlock } from '@/services/lego_blocks/units/sheetRowsBlock'

// ── Giving the person a file ──
export { saveTabWorkbookOrch } from '@/services/orchestrators/tabWorkbookOrch'
export { toTabCsvOrch, downloadTabTextFileOrch } from '@/services/orchestrators/tabServicesOrch'
export { TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK, type TabWorkbookCellBlock, type TabWorkbookColumnBlock, type TabWorkbookSheetBlock } from '@/services/lego_blocks/units/tabWorkbookBlock'

// ═════ ServiceKit (docs/personal-tabs/kit/servicekit.md) ═════

// ── Data the tab fetches by itself ──
export {
  defineTabSyncOrch,
  type TabSyncBlock,
  type TabSyncDefinitionBlock,
  type TabSyncEachBlock,
  type TabSyncJobBlock,
  type TabSyncFetchBlock,
  type TabSyncAnswerBlock,
} from '@/services/orchestrators/tabSyncOrch'
export { SyncNotCoveredError, SyncNeedsYouError, SyncAwayError, SyncNotCoveredBlock, SyncNeedsYouBlock, SyncAwayBlock } from '@/services/orchestrators/syncEngineOrch'
export { default as TabSyncLineBlock } from '@/components/lego_blocks/integrations/TabSyncLineBlock'
export { useTabSyncBlock } from '@/components/lego_blocks/hooks/useTabSyncBlock'
// The line and the sheet alone, for something that is not a sync
export { SyncLineBlock, type SyncToneBlock } from '@/components/lego_blocks/units/ui/SyncSheetPartsBlock'
export { SyncPanelBlock, type SyncMarkBlock, type SyncRecentGroupBlock, type SyncRowBlock } from '@/components/lego_blocks/units/ui/SyncPanelBlock'

// ── The web, once ──
export { fetchTabWebTextOrch, fetchTabWebJsonOrch, fetchTabWebBytesOrch, printTabWebPageOrch, type TabWebAnswerBlock, type TabWebBytesBlock } from '@/services/orchestrators/tabServicesOrch'
export { readTabSiteOrch, type TabSiteRequestBlock } from '@/services/orchestrators/tabSiteOrch'

// ── Keys and sign-ins ──
export { ConnectionRowBlock } from '@/components/lego_blocks/units/ConnectionRowBlock'
export { SecretFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
export { useTabSecretBlock, type UseTabSecretBlock } from '@/components/lego_blocks/hooks/useTabSecretBlock'
export { requestWithTabSecretOrch, readTabSecretStatusOrch } from '@/services/orchestrators/tabServicesOrch'
export { readTabMailStatusOrch } from '@/services/orchestrators/tabMailOrch'

// ── Mail ──
export { useTabMailLoginBlock, type UseTabMailLoginBlock } from '@/components/lego_blocks/hooks/useTabMailLoginBlock'
export { TabMailAccountRowBlock } from '@/components/lego_blocks/integrations/TabMailAccountRowBlock'
export { TabMailLabelFieldBlock } from '@/components/lego_blocks/integrations/TabMailLabelFieldBlock'
export { fetchTabMailOrch, listTabMailLabelsOrch, markTabMailOrch, type TabMailQueryBlock, type TabMailMessageBlock, type TabMailFetchBlock } from '@/services/orchestrators/tabMailOrch'

// ── The tab's own engine ──
// The tab's own main-process code, for the few things the kit cannot do (docs/personal-tabs/ENGINES.md)
export { useTabEngineBlock, type UseTabEngineBlock } from '@/components/lego_blocks/hooks/useTabEngineBlock'

// ═════ AIKit (docs/personal-tabs/kit/aikit.md) ═════

// ── Asking ──
export { askTabAiOrch, readTabLocalAiOrch, type TabLocalAiBlock } from '@/services/orchestrators/tabServicesOrch'
export { askTabAiShapeOrch, TabAiProblemBlock, type AskTabAiShapeBlock, type TabAiShapeBlock } from '@/services/orchestrators/tabAiShapeOrch'
export { s as aiShapeBlock } from '@/services/lego_blocks/units/intelligence/schemaBlock'
export { findQuotationBlock } from '@/services/lego_blocks/units/quotationBlock'

// ── AI sessions ──
export { useOpenSessionsBlock, type UseOpenSessionsBlock } from '@/components/lego_blocks/hooks/useOpenSessionsBlock'
export { useLeftSessionTabsBlock, type UseLeftSessionTabsBlock } from '@/components/lego_blocks/hooks/useLeftSessionTabsBlock'
export { useNamedSessionsBlock } from '@/components/lego_blocks/hooks/useNamedSessionsBlock'
export { SessionTimelineBlock, type TimelineSessionBlock } from '@/components/lego_blocks/integrations/SessionTimelineBlock'
export { default as SessionTranscriptBlock } from '@/components/lego_blocks/integrations/SessionTranscriptBlock'
export { useSessionSummaryBlock } from '@/components/lego_blocks/hooks/useSessionSummaryBlock'
export { SessionShownFilesBlock } from '@/components/lego_blocks/integrations/SessionShownFilesBlock'
export { sittingAtBlock } from '@/services/lego_blocks/units/namedSessionBlock'
export { coordinatorNameBlock, topicSessionNameBlock, coordinateWordsBlock } from '@/services/lego_blocks/units/claudeSessionStartTypesBlock'
export type { ClaudeSessionLeftoversBlock, LeftTabChoiceBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'
export type { ClosedSessionBlock, OpenSessionBlock, LeftSessionTabBlock } from '@/services/orchestrators/openSessionsOrch'
export type { NamedSessionInfoBlock } from '@/services/orchestrators/namedSessionsOrch'

// ── The plan's week ──
export { usePlanWeekBlock, type PlanWeekBlock } from '@/components/lego_blocks/hooks/usePlanWeekBlock'
export { useWeekShareUsedBlock } from '@/components/lego_blocks/hooks/useWeekShareUsedBlock'
export type { WeekShareUsedBlock } from '@/services/lego_blocks/units/weekShareUsedBlock'

// ── Threads and So Far ──
export { githubThreadsOrch, GithubThreadsErrorBlock } from '@/services/orchestrators/tabServicesOrch'
export {
  readThreadPostBlock,
  isQuietThreadPostBlock,
  threadWorkSpellsBlock,
  threadWorkersSinceBlock,
  threadGivenBlock,
  threadHearerBlock,
  threadAnsweredBlock,
  threadStateBlock,
  threadRemindOnBlock,
  threadPausedBlock,
  weekShareInBlock,
  writeWeekShareBlock,
  type ThreadPostBlock,
  type ThreadWorkMarkBlock,
  type ThreadWorkSpellBlock,
} from '@/services/lego_blocks/units/threadPostBlock'
export { readThreadStatePageBlock, THREAD_STATE_FOR_PERSON_BLOCK, type ThreadStatePageBlock } from '@/services/lego_blocks/units/threadStatePageBlock'
export { readSoFarSectionsOrch, type SoFarSectionsBlock } from '@/services/orchestrators/soFarSectionsOrch'
export { useLatestThreadRoundsBlock, useThreadRoundsBlock } from '@/components/lego_blocks/hooks/useThreadRoundsBlock'
export { readThreadRoundPageOrch, readThreadRoundPictureOrch, threadRoundPathOrch } from '@/services/orchestrators/threadRoundsOrch'
export type { ThreadRoundBlock, ThreadRoundFileBlock } from '@/services/lego_blocks/units/threadRoundBlock'
export type { GithubThreadIssueBlock } from '@/services/lego_blocks/units/githubThreadsTypesBlock'
