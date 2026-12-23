import { FileStack, ReceiptText } from 'lucide-react'
import { TabWorkspaceBlock, useTabPlaceBlock, type WorkspaceNavSectionBlock } from '@/components/kit/UIKit'
import { useTabLogBlock } from '@/components/kit/DataKit'
import FilesPageBlock from './FilesPageBlock'
import LinesPageBlock from './LinesPageBlock'
import { TAB, filesRead, lines } from './statementsBlock'

// ─────────────────────────────────────────────────────────────────────────────
// REFERENCE TAB: files the person already has.
//
// The shape to copy when what the tab keeps comes out of files: statements,
// receipts, exports from another program, attachments of a mail.
//
//   Lines   every line of every file in one table, and a workbook made from it
//   Files   where files are dropped, and what came of each
//
// readStatementBlock.ts knows what a statement looks like and is the file to
// change for a real one; bringInOrch.ts is the way in and holds for any.
// ─────────────────────────────────────────────────────────────────────────────

export default function StatementsTabOrch() {
  const kept = useTabLogBlock(lines)
  const read = useTabLogBlock(filesRead)
  const [view, setView] = useTabPlaceBlock<'lines' | 'files'>(TAB, 'lines')
  const unread = read.rows.filter(file => file.why).length

  const sections: WorkspaceNavSectionBlock[] = [{
    id: 'views',
    label: 'Statements',
    items: [
      { id: 'lines', label: 'Lines', icon: ReceiptText, trailing: kept.rows.length > 0 ? String(kept.rows.length) : undefined, active: view === 'lines', onSelect: () => setView('lines') },
      { id: 'files', label: 'Files', icon: FileStack, trailing: unread > 0 ? `${unread} unread` : undefined, active: view === 'files', onSelect: () => setView('files') },
    ],
  }]

  return (
    <TabWorkspaceBlock tab={TAB} title="Statements" sections={sections}>
      {view === 'lines' ? <LinesPageBlock kept={kept} onAddFiles={() => setView('files')} /> : <FilesPageBlock read={read} />}
    </TabWorkspaceBlock>
  )
}
