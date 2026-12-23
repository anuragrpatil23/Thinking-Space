// THE KIT: everything a personal tab is built from, behind one import.
//
//   import { TabPageBlock, DataTableBlock, useTabRecordsBlock, tabField } from '@/components/kit'
//
// A tab imports from here, from `react`, from `lucide-react` (icons) and from
// its own folder. Nothing else. `npm run tabs:check` enforces that, and
// docs/personal-tabs/KIT.md says what each piece is for and when to pick it.
//
// Adding to the kit: write the piece where the architecture contract puts it
// (docs/contracts/CODE-ARCHITECTURE.md), export it here under its real name,
// and give it a section in KIT.md. A test fails until all three agree.
//
// This is the one barrel file in the app. It exists because "one place to look"
// is what stops an agent rebuilding what is already here.

// ── Declaring a tab ──
export type { ExampleTabBlock, ExampleFileBlock, ExampleFilesBlock } from '@/services/lego_blocks/units/exampleTabBlock'
export { definePersonalTabBlock, personalTabRouteBlock, type PersonalTabManifestBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
export type { TabFindBlock, TabFindItemBlock } from '@/services/lego_blocks/units/tabFindBlock'

// ── The tab's frame and its pages ──
export { TabWorkspaceBlock } from '@/components/lego_blocks/integrations/TabWorkspaceBlock'
export type { WorkspaceNavSectionBlock, WorkspaceNavGroupBlock, WorkspaceNavItemBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
export { TabPageBlock, TabSectionBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
export { HeadingBlock, type HeadingLevelBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
export { WorkspacePanelBlock, panelClassBlock, WorkspaceSectionLabelBlock, WorkspaceSegmentedBlock, WorkspaceFactRowBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
export { WorkspaceWidePanelBlock } from '@/components/lego_blocks/units/ui/WorkspaceWidePanelBlock'
export { ActionBarBlock, IconButtonBlock, type TabActionBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
export { SidePanelBlock } from '@/components/lego_blocks/units/ui/SidePanelBlock'
export { PagePanelBlock } from '@/components/lego_blocks/units/ui/PagePanelBlock'
export { DialogBlock, ConfirmDialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
export { LoadedPictureBlock, OpeningPictureBlock } from '@/components/lego_blocks/units/ui/LoadedPictureBlock'
export { PickDialogBlock, type PickOptionBlock } from '@/components/lego_blocks/units/ui/PickDialogBlock'
export { useConfirmDialogBlock, type ConfirmQuestionBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'

// ── A board on a canvas, and what is selected on it ──
export { default as BoardPageBlock } from '@/components/lego_blocks/units/ui/BoardPageBlock'
export { BoardSheetBlock, useBoardDotsBlock } from '@/components/lego_blocks/units/ui/BoardSheetBlock'
export { centreOnBoardBlock } from '@/components/lego_blocks/units/ui/boardCentreBlock'
export { LinkedBoardBlock, type LinkedBoardBoxBlock, type BoardFillBlock } from '@/components/lego_blocks/units/ui/LinkedBoardBlock'
export { layoutLinkedBoardBlock, type LinkedBoardNodeBlock, type LinkedBoardLayoutBlock } from '@/services/lego_blocks/units/linkedBoardLayoutBlock'
export { InspectorPanelBlock, InspectorSectionBlock, InspectorLinksBlock, type InspectorLinkBlock } from '@/components/lego_blocks/units/ui/InspectorPanelBlock'
export {
  default as RecordPanelBlock,
  RecordPanelLeadBlock,
  RecordPanelSectionBlock,
  RecordPanelTextBlock,
  type RecordPanelOutlineRowBlock,
} from '@/components/lego_blocks/units/ui/RecordPanelBlock'
export { default as MarkdownTextBlock } from '@/components/lego_blocks/units/ui/MarkdownTextBlock'
export { MarkdownTableBlock, markdownTableComponentsBlock } from '@/components/lego_blocks/units/ui/markdownTableBlock'

// ── Icons: one for each thing the app names ──
export * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
export type { AppIconBlock } from '@/components/lego_blocks/units/ui/appIconsBlock'
export type { AppIconMeaningBlock } from '@/components/lego_blocks/units/ui/appIconNotesBlock'

// ── Showing things ──
export { DataTableBlock, TableCellBlock, TableNameCellBlock, type DataTableColumnBlock, type DataTableEditBlock, type DataTableGroupBlock, type DataTableRowPlaceBlock, type DataTableRowToneBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
export { TableBarBlock, type TableBarPartBlock } from '@/components/lego_blocks/units/ui/TableBarBlock'
export { NumberGridBlock, type NumberGridColumnBlock, type NumberGridRowBlock, type NumberGridCellBlock, type NumberGridOverBlock } from '@/components/lego_blocks/units/ui/NumberGridBlock'
export { ResizablePaneBlock } from '@/components/lego_blocks/units/ui/ResizablePaneBlock'
export { default as WorkspacePaneFillBlock } from '@/components/lego_blocks/units/ui/WorkspacePaneFillBlock'
export { ListAndReadingBlock, ReadingListGroupBlock, ReadingListRowBlock } from '@/components/lego_blocks/units/ui/ListAndReadingBlock'
export { ListGroupBlock, ListRowBlock } from '@/components/lego_blocks/units/ui/ListBlock'
export { CardGridBlock, InfoCardBlock, InitialMarkBlock } from '@/components/lego_blocks/units/ui/CardGridBlock'
export { default as MonthStripBlock, type MonthStripItemBlock } from '@/components/lego_blocks/units/ui/MonthStripBlock'
export { BoardBlock, type BoardColumnBlock } from '@/components/lego_blocks/units/ui/BoardBlock'
export { CalendarMonthBlock, monthOfTabDayBlock } from '@/components/lego_blocks/units/ui/CalendarMonthBlock'
export { TimelineBlock, type TimelineItemBlock } from '@/components/lego_blocks/units/ui/TimelineBlock'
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
export { default as ChipBadgeBlock, type ChipColorBlock, type LabelToneBlock } from '@/components/lego_blocks/units/ChipBadgeBlock'
export { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
export { ViewTabsBlock, type ViewTabBlock } from '@/components/lego_blocks/units/ui/ViewTabsBlock'
export { default as LightMarkdownTextBlock } from '@/components/lego_blocks/units/LightMarkdownTextBlock'

// ── Marking words, writing by hand ──
export { MarkableTextBlock, type TextMarkBlock, type TextMarkChoiceBlock } from '@/components/lego_blocks/units/ui/MarkableTextBlock'
export { findTextPassageBlock, type TextRangeBlock } from '@/services/lego_blocks/units/textMarksBlock'
export { nearestTextBlock, type NearestTextChoiceBlock } from '@/services/lego_blocks/units/nearestTextBlock'
export { ProjectColorAreaBlock, ProjectColorMarkBlock, ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
export { TONE_CLASS_BLOCK, type ToneBlock } from '@/components/lego_blocks/units/ui/toneClassBlock'
export { InkSheetBlock } from '@/components/lego_blocks/integrations/InkSheetBlock'
export type { InkSheetStrokeBlock } from '@/services/lego_blocks/units/inkSheetBlock'
export { joinInkFencedBlock, splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'

// ── Nothing to show, still loading, something broke ──
export { default as MoonStillBlock } from '@/components/lego_blocks/units/MoonStillBlock'
export {
  DataStateBlock,
  EmptyStateBlock,
  LoadingStateBlock,
  ErrorStateBlock,
  BannerBlock,
  UnreadableFilesBlock,
  ProgressBarBlock,
  StateLineBlock,
  type BannerToneBlock,
} from '@/components/lego_blocks/units/ui/StateBlock'
export { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
export { showTabNoticeBlock, showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

// ── Typing and picking ──
export { Button } from '@/components/lego_blocks/units/ui/button'
export {
  FormBlock,
  FormActionsBlock,
  FieldRowBlock,
  FieldBlock,
  TextFieldBlock,
  TextAreaFieldBlock,
  NumberFieldBlock,
  DateFieldBlock,
  SelectFieldBlock,
  SwitchFieldBlock,
  CheckboxBlock,
  SearchFieldBlock,
  TagsFieldBlock,
  SecretFieldBlock,
  type SelectOptionBlock,
} from '@/components/lego_blocks/units/ui/FieldsBlock'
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
export { ComposerBlock, ComposerPillBlock, ComposerActionBlock, FieldActionBlock, type ComposerBlockProps, type ComposerBlockHandle } from '@/components/lego_blocks/units/ui/ComposerBlock'
export { default as ColorPickerBlock, type ColorPickerBlockProps } from '@/components/lego_blocks/units/ColorPickerBlock'
export { TextInPlaceBlock } from '@/components/lego_blocks/units/ui/TextInPlaceBlock'
export { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle, type InlineEditorBlockProps } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
export { PopoverBlock, type PopoverBlockProps } from '@/components/lego_blocks/units/ui/PopoverBlock'
export { HoverCardBlock } from '@/components/lego_blocks/units/ui/HoverCardBlock'
export { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'
export { default as OverflowMenuButtonBlock } from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
export { default as ContextMenuBlock, type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
export { SwipeRowBlock, type SwipeActionBlock } from '@/components/lego_blocks/units/ui/SwipeRowBlock'
export { PreviewMenuBlock } from '@/components/lego_blocks/units/ui/PreviewMenuBlock'
export { usePullToRefreshBlock } from '@/components/lego_blocks/hooks/shared/usePullToRefreshBlock'

// ── Keeping data (plain files in the vault) ──
export { tabField, type TabRecordBlock, type TabValuesBlock, type TabFieldsBlock } from '@/services/lego_blocks/units/tabRecordCodecBlock'
export {
  defineTabCollectionOrch,
  defineTabThingsOrch,
  defineTabLogOrch,
  defineTabJournalOrch,
  tabThingCollectionOrch,
  tabThingLogOrch,
  tabThingJournalOrch,
  loadTabLogRowsOrch,
  appendTabLogRowOrch,
  appendTabLogRowsOrch,
  loadTabRecordsOrch,
  loadTabThingsOrch,
  addTabRecordOrch,
  updateTabRecordOrch,
  updateTabLogRowOrch,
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
export { listTabFilesOrch, hashTabFileOrch, moveTabFileOrch, saveTabFilesOrch, type TabFileBlock, type TabSavedFileBlock } from '@/services/orchestrators/tabFilesOrch'
export { FileDropBlock } from '@/components/lego_blocks/units/ui/FileDropBlock'
export type { TabDataFolderBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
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
export { DocumentProblemBlock, type DocumentProblemKindBlock } from '@/services/lego_blocks/units/documentProblemBlock'
export type { PdfTextPagesBlock, PdfTextItemBlock } from '@/services/lego_blocks/units/pdfTextPositionsBlock'
export { TabPdfViewBlock } from '@/components/lego_blocks/integrations/TabPdfViewBlock'
export { saveTabWorkbookOrch } from '@/services/orchestrators/tabWorkbookOrch'
export { trashTabFilesOrch } from '@/services/orchestrators/tabFileTrashOrch'
export type { TabTrashResultBlock } from '@/services/orchestrators/tabFileTrashOrch'
export { TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK } from '@/services/lego_blocks/units/tabWorkbookBlock'
export type { TabWorkbookCellBlock, TabWorkbookColumnBlock, TabWorkbookSheetBlock } from '@/services/lego_blocks/units/tabWorkbookBlock'
export type { SheetRowsBlock, SheetCellBlock } from '@/services/lego_blocks/units/sheetRowsBlock'
export { useTabDocumentPasswordsBlock, type UseTabDocumentPasswordsBlock } from '@/components/lego_blocks/hooks/useTabDocumentPasswordsBlock'
export { useTabThingsBlock, type UseTabThingsBlock } from '@/components/lego_blocks/hooks/useTabThingsBlock'
export { useTabJournalBlock, type UseTabJournalBlock } from '@/components/lego_blocks/hooks/useTabJournalBlock'
export { useTabLogBlock, type UseTabLogBlock } from '@/components/lego_blocks/hooks/useTabLogBlock'
export { usePersonalTabNameBlock } from '@/components/lego_blocks/hooks/usePersonalTabNameBlock'
export { useTabSettingsBlock } from '@/components/lego_blocks/hooks/useTabSettingsBlock'
export { useTabDraftBlock } from '@/components/lego_blocks/hooks/useTabDraftBlock'
export { useOpenTabBlock, useTabPlaceBlock } from '@/components/lego_blocks/hooks/useTabPlaceBlock'
export { useSessionStateBlock } from '@/components/lego_blocks/hooks/shared/useSessionStateBlock'
export type { TabLoadStatusBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
export { useTabCachedBlock } from '@/components/lego_blocks/hooks/useTabCachedBlock'
export type { TabCachedBlock, TabCachedOptionsBlock, TabCachedStatusBlock } from '@/components/lego_blocks/hooks/useTabCachedBlock'
export { defineTabReadCacheBlock } from '@/services/lego_blocks/integrations/tabReadCacheBlock'
export type { TabReadCacheBlock, TabReadCacheOptionsBlock } from '@/services/lego_blocks/integrations/tabReadCacheBlock'

// ── Doing things beyond the tab ──
export { useNamedSessionsBlock } from '@/components/lego_blocks/hooks/useNamedSessionsBlock'
export type { NamedSessionInfoBlock } from '@/services/orchestrators/namedSessionsOrch'
export type { LeftTabChoiceBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'
export { useLeftSessionTabsBlock, type UseLeftSessionTabsBlock } from '@/components/lego_blocks/hooks/useLeftSessionTabsBlock'
export { useOpenSessionsBlock, type UseOpenSessionsBlock } from '@/components/lego_blocks/hooks/useOpenSessionsBlock'
export type { ClosedSessionBlock, LeftSessionTabBlock, OpenSessionBlock } from '@/services/orchestrators/openSessionsOrch'
export type { ClaudeSessionLeftoversBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'
export { coordinateWordsBlock, coordinatorNameBlock, topicSessionNameBlock } from '@/services/lego_blocks/units/claudeSessionStartTypesBlock'
export { usePlanWeekBlock, type PlanWeekBlock } from '@/components/lego_blocks/hooks/usePlanWeekBlock'
export { readSoFarSectionsOrch, type SoFarSectionsBlock } from '@/services/orchestrators/soFarSectionsOrch'
export { useWeekShareUsedBlock } from '@/components/lego_blocks/hooks/useWeekShareUsedBlock'
export type { WeekShareUsedBlock } from '@/services/lego_blocks/units/weekShareUsedBlock'
export { SessionShownFilesBlock } from '@/components/lego_blocks/integrations/SessionShownFilesBlock'
export { useLatestThreadRoundsBlock, useThreadRoundsBlock } from '@/components/lego_blocks/hooks/useThreadRoundsBlock'
export { openThreadRoundPageOrch, readThreadRoundPictureOrch } from '@/services/orchestrators/threadRoundsOrch'
export type { ThreadRoundBlock } from '@/services/lego_blocks/units/threadRoundTypesBlock'
export { sittingAtBlock } from '@/services/lego_blocks/units/namedSessionBlock'
export { useSessionSummaryBlock } from '@/components/lego_blocks/hooks/useSessionSummaryBlock'
export { SessionTimelineBlock, type TimelineSessionBlock } from '@/components/lego_blocks/integrations/SessionTimelineBlock'
export { default as SessionTranscriptBlock } from '@/components/lego_blocks/integrations/SessionTranscriptBlock'
export { useTabTaskBlock, type TabTaskOptionsBlock, type UseTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
export { useOpenVaultFileBlock } from '@/components/lego_blocks/hooks/useOpenVaultFileBlock'
export { useReadVaultFileBlock } from '@/components/lego_blocks/hooks/useReadVaultFileBlock'
export { useTabSecretBlock, type UseTabSecretBlock } from '@/components/lego_blocks/hooks/useTabSecretBlock'
export { useTabMailLoginBlock, type UseTabMailLoginBlock } from '@/components/lego_blocks/hooks/useTabMailLoginBlock'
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
export {
  fetchTabMailOrch,
  listTabMailLabelsOrch,
  markTabMailOrch,
  readTabMailStatusOrch,
  type TabMailQueryBlock,
  type TabMailMessageBlock,
  type TabMailFetchBlock,
} from '@/services/orchestrators/tabMailOrch'
export { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
export {
  askTabAiOrch,
  readTabLocalAiOrch,
  type TabLocalAiBlock,
  fetchTabWebTextOrch,
  fetchTabWebJsonOrch,
  fetchTabWebBytesOrch,
  printTabWebPageOrch,
  requestWithTabSecretOrch,
  readTabSecretStatusOrch,
  githubThreadsOrch,
  GithubThreadsErrorBlock,
  searchTabVaultOrch,
  findTabVaultFileOrch,
  toTabCsvOrch,
  downloadTabTextFileOrch,
  copyTabTextOrch,
  type TabVaultHitBlock,
  type TabWebAnswerBlock,
  type TabWebBytesBlock,
} from '@/services/orchestrators/tabServicesOrch'
export type { GithubThreadIssueBlock } from '@/services/lego_blocks/units/githubThreadsTypesBlock'
export { isQuietThreadPostBlock, readThreadPostBlock, threadAnsweredBlock, threadGivenBlock, threadHearerBlock, threadPausedBlock, threadRemindOnBlock, threadStateBlock, threadWorkersSinceBlock, threadWorkSpellsBlock, weekShareInBlock, writeWeekShareBlock, type ThreadPostBlock, type ThreadWorkMarkBlock, type ThreadWorkSpellBlock } from '@/services/lego_blocks/units/threadPostBlock'
export { THREAD_STATE_FOR_PERSON_BLOCK, readThreadStatePageBlock } from '@/services/lego_blocks/units/threadStatePageBlock'
export type { ThreadStatePageBlock } from '@/services/lego_blocks/units/threadStatePageBlock'
// The tab's own main-process code, for the few things the kit cannot do (docs/personal-tabs/ENGINES.md)
export { useTabEngineBlock, type UseTabEngineBlock } from '@/components/lego_blocks/hooks/useTabEngineBlock'
export { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
export { useRouteActivityBlock, useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

// ── The tab's page in Settings (`settings` in tab.tsx) ──
export { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
// ── The tab's sign-ins on Settings ▸ Accounts (`accounts` in tab.tsx) ──
export { ConnectionRowBlock } from '@/components/lego_blocks/units/ConnectionRowBlock'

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
export { SyncAwayBlock, SyncNeedsYouBlock, SyncNotCoveredBlock } from '@/services/orchestrators/syncEngineOrch'
export { useTabSyncBlock } from '@/components/lego_blocks/hooks/useTabSyncBlock'
export { default as TabSyncLineBlock } from '@/components/lego_blocks/integrations/TabSyncLineBlock'
// The line and the sheet alone, for something that is not a sync
export { SyncLineBlock, type SyncToneBlock } from '@/components/lego_blocks/units/ui/SyncSheetPartsBlock'
export { SyncPanelBlock, type SyncRowBlock, type SyncMarkBlock, type SyncRecentGroupBlock } from '@/components/lego_blocks/units/ui/SyncPanelBlock'

// ── Writing numbers and days for people ──
export {
  formatTabDayBlock,
  formatTabHourBlock,
  formatTabMonthBlock,
  formatTabDayFromNowBlock,
  formatTabTimeAgoBlock,
  formatTabDayTimeBlock, formatTabFullTimeBlock, formatTabTimeBlock,
  formatTabDurationBlock,
  formatTabNumberBlock,
  formatTabMoneyBlock,
  formatTabPercentBlock,
  formatTabCountBlock,
  toTabDayBlock,
  parseTabDayBlock,
} from '@/services/lego_blocks/units/tabFormatBlock'
export { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
