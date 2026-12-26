import { lazy, Suspense, useEffect, useState } from 'react'
import { MadeOfSheetBlock } from '@/components/lego_blocks/integrations/MadeOfSheetBlock'
import { TabPdfViewBlock } from '@/components/lego_blocks/integrations/TabPdfViewBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { TabPictureBlock } from '@/components/lego_blocks/units/ui/TabPictureBlock'
import { isImageDocumentPathBlock } from '@/services/lego_blocks/units/imageDocumentPathBlock'
import type { MadeOfPaperBlock } from '@/services/lego_blocks/units/madeOfBlock'
import { readTabVaultNoteOrch } from '@/services/orchestrators/tabVaultFilesOrch'

const MarkdownTextBlock = lazy(() => import('@/components/lego_blocks/units/ui/MarkdownTextBlock'))

function Note({ path }: { path: string }) {
  const [read, setRead] = useState<{ body?: string; problem?: string } | null>(null)
  useEffect(() => {
    let isHere = true
    readTabVaultNoteOrch(path).then(
      note => { if (isHere) setRead(note ? { body: note.body } : { problem: 'There is no such file.' }) },
      (error: unknown) => { if (isHere) setRead({ problem: error instanceof Error ? error.message : String(error) }) },
    )
    return () => { isHere = false }
  }, [path])
  if (!read) return <LoadingStateBlock />
  if (read.body === undefined) return <ErrorStateBlock title="This note could not be read" description={`${path}. ${read.problem}`} />
  return <Suspense fallback={<LoadingStateBlock />}><div className="max-h-[60vh] select-text overflow-y-auto rounded-control bg-muted/40 px-4 py-3 text-body"><MarkdownTextBlock text={read.body} /></div></Suspense>
}

function Paper({ paper, tab }: { paper: MadeOfPaperBlock; tab?: string }) {
  const { path, page, draw, label } = paper
  if (draw) return <>{draw()}</>
  if (path && tab && /\.pdf$/i.test(path)) return <div className="h-[60vh] min-h-72 overflow-hidden rounded-control border border-border/60"><TabPdfViewBlock key={path} tab={tab} path={path} page={page} className="h-full" /></div>
  if (path && tab && isImageDocumentPathBlock(path)) return <TabPictureBlock key={path} tab={tab} path={path} title={label} maxHeight={480} />
  if (path && tab && /\.(xlsx?|csv)$/i.test(path)) return <MadeOfSheetBlock key={path} paper={{ ...paper, path }} tab={tab} />
  if (path && /\.(md|txt)$/i.test(path)) return <Note key={path} path={path} />
  return <ErrorStateBlock title="This cannot be shown here" description={path ?? label} />
}

/** The papers behind a figure, one in sight and the others by name. */
export default function MadeOfPapersBlock({ papers, tab }: { papers: MadeOfPaperBlock[]; tab?: string }) {
  const [picked, setPicked] = useState<string | null>(null)
  const paper = papers.find(one => one.id === picked) ?? papers[0]
  return (
    <>
      {papers.length > 1
        ? <div className="mb-2.5 flex flex-wrap gap-1.5">{papers.map(one => <ChipBlock key={one.id} on={one === paper} onClick={() => setPicked(one.id)}>{one.label}</ChipBlock>)}</div>
        : <p className="mb-2 text-label text-muted-foreground">{paper.label}</p>}
      <Paper paper={paper} tab={tab} />
    </>
  )
}
