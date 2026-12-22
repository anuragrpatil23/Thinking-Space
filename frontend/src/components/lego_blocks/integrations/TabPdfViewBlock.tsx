import { lazy, Suspense } from 'react'
import { insideTabDataFoldersBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
import { ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

// The app's own PDF reader inside a personal tab's pane: the real pages, zoom and marks, the same
// reader Explorer opens. A protected PDF opens with the saved document passwords, unlocked by the
// desktop app's sealed reader (pdfDocumentsOrch.ts); the tab never sees a password. Only a file in
// one of the tab's folders. The reader (and pdf.js) loads when the first one is shown.

const PdfDocumentBlock = lazy(() => import('@/components/lego_blocks/integrations/PdfDocumentBlock'))

export function TabPdfViewBlock({ tab, path, page, className }: { tab: string; path: string; /** The page to open at, from 1. Change it and the reader goes there. */ page?: number; className?: string }) {
  const inside = insideTabDataFoldersBlock(tab, path)
  if (!inside) return <ErrorStateBlock title="This PDF is not in one of the tab's folders" description={`${path}. Give the tab its folder in Settings → Your tabs.`} />
  return (
    <Suspense fallback={<LoadingStateBlock />}>
      <PdfDocumentBlock path={inside} page={page} className={className} countsAsReading={false} />
    </Suspense>
  )
}
