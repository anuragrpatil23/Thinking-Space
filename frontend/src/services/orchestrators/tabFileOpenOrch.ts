import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { insideTabDataFoldersBlock, tabDataFoldersBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
import { openVaultPathWithDefaultAppOrch } from '@/services/orchestrators/fileSystemOrch'

/** What a person reads or fills in. Nothing that runs, and none of Office's kinds that are made to carry macros. */
const DOCUMENTS = ['xlsx', 'xls', 'ods', 'numbers', 'csv', 'tsv', 'docx', 'odt', 'pages', 'pptx', 'pdf', 'txt', 'md']

/**
 * Opens a document in one of the tab's folders in the program this computer
 * uses for it: a workbook in Excel, where the person corrects a figure. On the
 * iPhone it is shown in Files. Returns once it was handed over; throws, saying
 * why, when it was not. Main checks the path again, and only shows in Finder
 * what would run (openVaultPathBlock.ts).
 */
export async function openTabFileOrch(tab: string, path: string): Promise<void> {
  const clean = insideTabDataFoldersBlock(tab, path)
  if (!clean) throw new Error(`File "${path}" is not in one of this tab's folders (${tabDataFoldersBlock(tab).join(', ')}). Declare the folder in the tab's dataFolders.`)
  const name = clean.split('/').pop() ?? ''
  const dot = name.lastIndexOf('.')
  if (dot < 1 || !DOCUMENTS.includes(name.slice(dot + 1).toLowerCase())) throw new Error(`"${name}" is not a document a tab may open (${DOCUMENTS.join(', ')}).`)
  if (await isCertainlyMissingBlock(getVaultFS(), clean)) throw new Error(`"${path}" is no longer there.`)
  await openVaultPathWithDefaultAppOrch(clean)
}
