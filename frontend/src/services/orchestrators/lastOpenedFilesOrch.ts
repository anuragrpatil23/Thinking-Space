import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { loadThinkingspaceReadingSessions } from '@/services/lego_blocks/integrations/thinkingspaceReadingBlock'
import { readLastReadDocumentsOrch } from '@/services/orchestrators/pdfReadingPositionSyncOrch'
import { loadReadingLibraryOrch } from '@/services/orchestrators/readingLibraryOrch'

/**
 * When the files of a folder were last read or marked in the app, on any device, by path, in ms; from what the app
 * keeps of it anyway: the place a PDF or a book was left at, the sittings with a file since `sinceMs`, and its
 * highlights. A device may keep any of the three without the others, so all are asked. A file it knows nothing of is
 * not there.
 */
export async function loadLastOpenedFilesOrch(folder: string, sinceMs: number): Promise<Map<string, number>> {
  const asked = [
    readLastReadDocumentsOrch(Infinity, folder),
    loadThinkingspaceReadingSessions(getVaultFS(), { sinceMs }).then(sittings => sittings.map(({ readingFilePath, endedIso }) => ({ path: readingFilePath ?? '', at: Date.parse(endedIso ?? '') }))),
    loadReadingLibraryOrch().then(({ sources }) => sources.map(({ source, latest }) => ({ path: source.path, at: latest }))),
  ]
  const last = new Map<string, number>()
  for (const found of await Promise.allSettled(asked)) {
    if (found.status === 'rejected') { console.warn('[lastOpenedFilesOrch] not all of it could be read:', found.reason); continue }
    for (const { path, at } of found.value) if (path.startsWith(`${folder}/`) && at > (last.get(path) ?? 0)) last.set(path, at)
  }
  return last
}
