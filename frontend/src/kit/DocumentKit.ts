// DocumentKit: notes, handwriting, PDFs, spreadsheets, zips.
//
//   import { MarkdownTextBlock } from '@/kit/DocumentKit'
//
// Each piece is described in docs/personal-tabs/kit/documentkit.md, in the order it stands here. The kits, and
// how a piece is added: ./index.ts. Only `export … from` lines here: the build counts on it (vite.config.ts).

// ── Notes and their text ──
export { default as MarkdownTextBlock } from '@/components/lego_blocks/units/ui/MarkdownTextBlock'
export { default as LightMarkdownTextBlock } from '@/components/lego_blocks/units/LightMarkdownTextBlock'
export { markdownTableComponentsBlock, MarkdownTableBlock } from '@/components/lego_blocks/units/ui/markdownTableBlock'
export { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle, type InlineEditorBlockProps } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
export { useReadVaultFileBlock, type ReadVaultFileOptionsBlock } from '@/components/lego_blocks/hooks/useReadVaultFileBlock'
export { useOpenVaultFileBlock } from '@/components/lego_blocks/hooks/useOpenVaultFileBlock'
export { loadLastOpenedFilesOrch } from '@/services/orchestrators/lastOpenedFilesOrch'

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
export { toTabCsvOrch, downloadTabFileOrch, downloadTabTextFileOrch } from '@/services/orchestrators/tabServicesOrch'
export type { TabWorkbookPrintBlock } from '@/services/lego_blocks/units/tabWorkbookPrintBlock'
export { TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK, type TabWorkbookCellBlock, type TabWorkbookColumnBlock, type TabWorkbookFormattedCellBlock, type TabWorkbookRowBlock, type TabWorkbookSheetBlock } from '@/services/lego_blocks/units/tabWorkbookBlock'
