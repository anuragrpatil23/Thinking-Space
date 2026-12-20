import { buildTabWorkbookBlock, type TabWorkbookSheetBlock } from '@/services/lego_blocks/units/tabWorkbookBlock'
import { saveTabFilesOrch, type TabSavedFileBlock } from './tabFilesOrch'

/**
 * Make an Excel workbook from the tab's rows and keep it in one of the tab's folders. Like every
 * file the kit saves, it never writes over one: a different file with that name makes this
 * "name (2).xlsx". Returns where it went.
 */
export async function saveTabWorkbookOrch(tab: string, folder: string, name: string, sheets: TabWorkbookSheetBlock[]): Promise<TabSavedFileBlock> {
  const fileName = /\.xlsx$/i.test(name) ? name : `${name}.xlsx`
  const bytes = await buildTabWorkbookBlock(sheets)
  const [saved] = await saveTabFilesOrch(tab, folder, [{ name: fileName, bytes }])
  return saved
}
