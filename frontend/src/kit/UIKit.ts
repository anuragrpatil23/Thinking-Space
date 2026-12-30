// UIKit: what is on screen. Ours, not Apple's, which only the Swift files in ios/ use.
//
//   import { TabPageBlock, DataTableBlock } from '@/kit/UIKit'
//
// Each piece is described in docs/personal-tabs/kit/uikit-….md, in the order it stands here. The kits, and
// how a piece is added: ./index.ts. Only `export … from` lines here: the build counts on it (vite.config.ts).

// ═════ the tab, its pages and typing ═════

// ── The tab itself (uikit-tab.md) ──
export { definePersonalTabBlock, personalTabRouteBlock, type PersonalTabManifestBlock, type TabWidgetBlock, type TabWidgetPropsBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
export type { TabFindBlock, TabFindItemBlock } from '@/services/lego_blocks/units/tabFindBlock'
export type { ExampleTabBlock, ExampleFilesBlock, ExampleFileBlock } from '@/services/lego_blocks/units/exampleTabBlock'
export { WidgetGlanceBlock } from '@/components/lego_blocks/units/ui/WidgetGlanceBlock'
export { TabWorkspaceBlock } from '@/components/lego_blocks/integrations/TabWorkspaceBlock'
export type { WorkspaceNavSectionBlock, WorkspaceNavGroupBlock, WorkspaceNavItemBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
export { useTabPlaceBlock, useOpenTabBlock } from '@/components/lego_blocks/hooks/useTabPlaceBlock'
export { usePersonalTabNameBlock } from '@/components/lego_blocks/hooks/usePersonalTabNameBlock'
export { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
export { usePageGroundBlock } from '@/components/lego_blocks/hooks/units/usePageGroundBlock'
export { useAppWorkAttentionBlock } from '@/components/lego_blocks/hooks/shared/useAppWorkAttentionBlock'
export { useScreenWakeLockBlock } from '@/components/lego_blocks/hooks/useScreenWakeLockBlock'
export { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
export { useStateNowBlock } from '@/components/lego_blocks/hooks/shared/useStateNowBlock'
export { useRouteActivityBlock, useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
export { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
export { SettingsOpenRowBlock, SettingsAddRowBlock, SettingsPageLinkBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
export { Switch } from '@/components/lego_blocks/units/ui/switch'

// ── Pages and panels (uikit-pages.md) ──
export { TabPageBlock, TabSectionBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
export { usePageOpensAtTopBlock } from '@/components/lego_blocks/hooks/units/usePlaceScrollBlock'
export { WorkspacePanelBlock, panelClassBlock, WorkspaceSectionLabelBlock, WorkspaceSegmentedBlock, WorkspaceFactRowBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
export { FOCUS_RING_CLASS_BLOCK, SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
export { HeadingBlock, type HeadingLevelBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
export { PageBarBlock, PageBarRowBlock } from '@/components/lego_blocks/units/ui/PageBarBlock'
export { usePageBarHeadingBlock } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
export { PageHeaderBlock } from '@/components/lego_blocks/units/ui/PageHeaderBlock'
export { TabbedCardBlock } from '@/components/lego_blocks/units/ui/TabbedCardBlock'
export { ViewTabsBlock, type ViewTabBlock } from '@/components/lego_blocks/units/ui/ViewTabsBlock'
export { SidePanelBlock } from '@/components/lego_blocks/units/ui/SidePanelBlock'
export { SheetFrameBlock, SheetCloseButtonBlock } from '@/components/lego_blocks/units/SheetFrameBlock'
export { scrollParentBlock } from '@/components/lego_blocks/units/scrollParentBlock'
export { WorkspaceWidePanelBlock } from '@/components/lego_blocks/units/ui/WorkspaceWidePanelBlock'
export { default as RecordPanelBlock, RecordPanelLeadBlock, RecordPanelSectionBlock, RecordPanelTextBlock, type RecordPanelOutlineRowBlock } from '@/components/lego_blocks/units/ui/RecordPanelBlock'
export { PagePanelBlock } from '@/components/lego_blocks/units/ui/PagePanelBlock'
export { ResizablePaneBlock } from '@/components/lego_blocks/units/ui/ResizablePaneBlock'
export { default as ListBesidePageBlock } from '@/components/lego_blocks/units/ListBesidePageBlock'
export { default as WorkspacePaneFillBlock } from '@/components/lego_blocks/units/ui/WorkspacePaneFillBlock'
export { PathBlock, type PathStepBlock } from '@/components/lego_blocks/units/ui/PathBlock'

// ── Buttons and typing (uikit-buttons.md) ──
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
export { SliderFieldBlock } from '@/components/lego_blocks/units/ui/SliderFieldBlock'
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

// ── Asking and floating (uikit-asking.md) ──
export { DialogBlock, ConfirmDialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
export { PickDialogBlock, type PickOptionBlock } from '@/components/lego_blocks/units/ui/PickDialogBlock'
export { TabPictureBlock } from '@/components/lego_blocks/units/ui/TabPictureBlock'
export { LoadedPictureBlock, OpeningPageBlock, OpeningPictureBlock } from '@/components/lego_blocks/units/ui/LoadedPictureBlock'
export { useConfirmDialogBlock, type ConfirmQuestionBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
export { PopoverBlock, type PopoverBlockProps } from '@/components/lego_blocks/units/ui/PopoverBlock'
export { HoverCardBlock } from '@/components/lego_blocks/units/ui/HoverCardBlock'
export { default as CursorTooltipBlock } from '@/components/lego_blocks/units/CursorTooltipBlock'
export { default as OverflowMenuButtonBlock } from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
export { default as ContextMenuBlock, type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
export { PreviewMenuBlock } from '@/components/lego_blocks/units/ui/PreviewMenuBlock'
export { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'

// ── Labels, colours and icons (uikit-labels.md) ──
export { default as ChipBadgeBlock, type ChipColorBlock, type LabelToneBlock } from '@/components/lego_blocks/units/ChipBadgeBlock'
export { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
export { default as TagLabelBlock } from '@/components/lego_blocks/units/TagLabelBlock'
export { default as TagChipListBlock } from '@/components/lego_blocks/units/TagChipListBlock'
export { ProjectColorAreaBlock, ProjectColorNameBlock, ProjectColorMarkBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
export { TONE_CLASS_BLOCK, type ToneBlock } from '@/components/lego_blocks/units/ui/toneClassBlock'
export { cn } from '@/lib/utils'
export * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
export type { AppIconBlock } from '@/components/lego_blocks/units/ui/appIconsBlock'
export type { AppIconMeaningBlock } from '@/components/lego_blocks/units/ui/appIconNotesBlock'

// ── Nothing to show, still loading, something broke, done (uikit-states.md) ──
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
export { ChecksBlock, type CheckStepBlock } from '@/components/lego_blocks/units/ui/ChecksBlock'

// ── Numbers and days in words (uikit-words.md) ──
export {
  formatTabDayBlock,
  formatTabMonthBlock,
  formatTabDayTimeBlock,
  formatTabFullTimeBlock,
  formatTabTimeBlock,
  formatTabHourBlock,
  formatTabDayFromNowBlock,
  formatTabDayInSentenceBlock,
  formatTabTimeAgoBlock,
  formatTabDurationBlock,
  formatTabNumberBlock,
  formatTabMoneyBlock,
  formatTabPercentBlock,
  formatTabCountBlock,
  toTabDayBlock,
  parseTabDayBlock,
} from '@/services/lego_blocks/units/tabFormatBlock'
export { shiftTabDayBlock, tabDaysBetweenBlock, tabWeekStartBlock } from '@/services/lego_blocks/units/tabDayCountBlock'
export { chartStepBlock } from '@/services/lego_blocks/units/chartScaleBlock'
export { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'

// ═════ tables, lists, days and charts (docs/personal-tabs/kit/uikit-tables.md) ═════

// ── Tables ──
export {
  DataTableBlock,
  TableNameCellBlock,
  TableCellBlock,
  TableTreeCellBlock,
  type DataTableColumnBlock,
  type DataTableEditBlock,
  type DataTableExtraBlock,
  type DataTableGroupBlock,
  type DataTableRowPlaceBlock,
  type DataTableRowToneBlock,
  type DataTableSideBlock,
} from '@/components/lego_blocks/units/ui/DataTableBlock'
export { TableBarBlock, type TableBarPartBlock } from '@/components/lego_blocks/units/ui/TableBarBlock'
export { NumberGridBlock, type NumberGridColumnBlock, type NumberGridRowBlock, type NumberGridCellBlock, type NumberGridOverBlock } from '@/components/lego_blocks/units/ui/NumberGridBlock'
export type { NumberGridChartBlock } from '@/components/lego_blocks/units/ui/NumberGridChartBlock'
export type { NumberGridPictureBlock, NumberGridBarGroupBlock, NumberGridBarBlock } from '@/components/lego_blocks/units/ui/NumberGridPictureBlock'

// ── Lists ──
export { ListGroupBlock, ListRowBlock } from '@/components/lego_blocks/units/ui/ListBlock'
export { CardGridBlock, InfoCardBlock, InitialMarkBlock } from '@/components/lego_blocks/units/ui/CardGridBlock'
export { NumberedNameBlock, NumberMarkBlock } from '@/components/lego_blocks/units/ui/NumberedNameBlock'
export { useOneTabStopBlock } from '@/components/lego_blocks/hooks/units/useOneTabStopBlock'
export { ListAndReadingBlock, ReadingListGroupBlock, ReadingListRowBlock } from '@/components/lego_blocks/units/ui/ListAndReadingBlock'
export { SwipeRowBlock, type SwipeActionBlock } from '@/components/lego_blocks/units/ui/SwipeRowBlock'
export { usePullToRefreshBlock } from '@/components/lego_blocks/hooks/shared/usePullToRefreshBlock'

// ── A conversation ──
export {
  ConversationBlock,
  ConversationPostBlock,
  ConversationRowBlock,
  ConversationWordsBlock,
  ConversationTimeBlock,
  type ConversationItemBlock,
  type ConversationPostContentBlock,
  type ConversationWhoBlock,
} from '@/components/lego_blocks/units/ui/ConversationBlock'

// ── Days ──
export { useDayInViewBlock, useDaysInViewBlock, type DaysInViewBlock } from '@/components/lego_blocks/hooks/shared/useDaysInViewBlock'
export { DAY_VIEWS_BLOCK, DayInViewLineBlock, DayInViewTitleBlock, DayLineBlock, DayPartBlock, DayTitleBlock, DayViewSwitchBlock, type DayViewBlock } from '@/components/lego_blocks/units/ui/DayTitleBlock'
export { CalendarMonthBlock, monthOfTabDayBlock } from '@/components/lego_blocks/units/ui/CalendarMonthBlock'
export { TimelineBlock, type TimelineItemBlock } from '@/components/lego_blocks/units/ui/TimelineBlock'
export { default as MonthStripBlock, type MonthStripItemBlock } from '@/components/lego_blocks/units/ui/MonthStripBlock'

// ── Numbers and charts ──
export { MadeOfFigureBlock } from '@/components/lego_blocks/units/ui/MadeOfCardBlock'
export type { MadeOfBlock, MadeOfFactBlock, MadeOfLookBlock, MadeOfPaperBlock, MadeOfPlaceBlock, MadeOfRowBlock } from '@/services/lego_blocks/units/madeOfBlock'
export { SummaryPanelBlock, StatBlock, StatRowBlock, StatStripBlock, type StatTrendBlock } from '@/components/lego_blocks/units/ui/StatBlock'
export { StatCellBlock } from '@/components/lego_blocks/units/ui/StatCellBlock'
export type { SummaryLookBlock, SummaryRowBlock } from '@/components/lego_blocks/units/ui/SummaryAcrossBlock'
export {
  ChartBlock,
  ChartLegendBlock,
  chartHatchBlock,
  DonutChartBlock,
  SparklineBlock,
  type ChartSeriesBlock,
  type ChartMarkBlock,
  type ChartEdgeBlock,
  type ChartStripBlock,
  type ChartStripItemBlock,
  type ChartSpanBlock,
  type ChartCalloutBlock,
  type ChartColorBlock,
  type ChartLegendItemBlock,
  type DonutSliceBlock,
} from '@/components/lego_blocks/units/ui/ChartBlock'
export { ScienceChartBlock } from '@/components/lego_blocks/units/ui/ScienceChartBlock'
export { ScienceHeadBlock, ScienceFootBlock, SCIENCE_CHOICE_UNDER_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/ScienceHeadBlock'
export { createScienceTogetherBlock, type ScienceTogetherBlock } from '@/services/lego_blocks/units/scienceTogetherBlock'
export { CHART_HUES_BLOCK, chartColorBlock, chartLineBlock, chartSurfaceBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
export { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
export { useElementSizeBlock } from '@/components/lego_blocks/hooks/shared/useElementSizeBlock'
export type { ScienceChartPropsBlock, ScienceTimeBlock, ScienceTimeLineBlock, ScienceTimePieceBlock, ScienceTimeBandBlock, ScienceTimeEdgeBlock, ScienceTimeStripItemBlock, ScienceTurnBlock, ScienceBarsBlock, ScienceBarRowBlock, ScienceBarSeriesBlock, ScienceLineBlock, ScienceRowBlock, ScienceDotBlock, ScienceAxisBlock, SciencePartBlock, ScienceWholeBlock, ScienceShareBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'

// ═════ boards (docs/personal-tabs/kit/uikit-boards.md) ═════

// ── Columns of cards ──
export { BoardBlock, type BoardColumnBlock } from '@/components/lego_blocks/units/ui/BoardBlock'

// ── A canvas, and what is selected on it ──
export { default as BoardPageBlock } from '@/components/lego_blocks/units/ui/BoardPageBlock'
export { BoardSheetBlock, useBoardDotsBlock } from '@/components/lego_blocks/units/ui/BoardSheetBlock'
export { centreOnBoardBlock } from '@/components/lego_blocks/units/ui/boardCentreBlock'
export { LinkedBoardBlock, type LinkedBoardBoxBlock, type BoardFillBlock } from '@/components/lego_blocks/units/ui/LinkedBoardBlock'
export { layoutLinkedBoardBlock, type LinkedBoardNodeBlock, type LinkedBoardLayoutBlock } from '@/services/lego_blocks/units/linkedBoardLayoutBlock'
export { BOARD_BADGE_GREEN_BLOCK, BOARD_BADGE_RED_BLOCK, BOARD_FILL_BLOCK, BOARD_HAND_FONT_STYLE_BLOCK, BOARD_HAND_ORANGE_BLOCK, BOARD_MARK_PINK_BLOCK, BOARD_SERIF_STYLE_BLOCK, boardPastelBlock } from '@/components/lego_blocks/units/ui/boardPaletteBlock'
export { InspectorPanelBlock, InspectorSectionBlock, InspectorLinksBlock, type InspectorLinkBlock } from '@/components/lego_blocks/units/ui/InspectorPanelBlock'
